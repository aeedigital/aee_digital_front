// @ts-nocheck
import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { execFileSync } from 'child_process';
import { AEE } from '@/lib/v2';
const base = AEE.gerarBase(1);
const regional = base.regionais[0];
const centrosDe = id => AEE.centrosAtivos(base).filter(c => c.regionalId === id);
const valorDe = c => (c && typeof c === 'object' ? c.v : c);

function montar(centros = centrosDe(regional.id), extra = {}) {
  return AEE.abaDeCentros({ base, centros, titulo: 'Regional ' + regional.nome, ano: 2026, ...extra });
}
const cabecalho = a => a.linhas[a.filtro - 1].map(valorDe);
const dados = a => a.linhas.slice(a.filtro);
const coluna = (a, nome) => cabecalho(a).indexOf(nome);

test('uma linha por centro, todas do mesmo tamanho do cabeçalho', () => {
  const a = montar();
  assert.equal(dados(a).length, centrosDe(regional.id).length);
  assert.ok(dados(a).every(l => l.length === cabecalho(a).length));
  assert.equal(new Set(dados(a).map(l => valorDe(l[0]))).size, dados(a).length);
});
test('faixas de grupo cobrem todas as colunas, sem sobreposição, e o painel congela título e primeira coluna', () => {
  const a = montar();
  const n = cabecalho(a).length;
  const faixa = a.linhas[a.filtro - 2];
  assert.equal(faixa.length, n);
  const cobertas = [];
  for (const ref of a.mesclar) {
    const [, c1, c2] = /^([A-Z]+)\d+:([A-Z]+)\d+$/.exec(ref);
    const num = s => [...s].reduce((t, ch) => t * 26 + ch.charCodeAt(0) - 64, 0);
    for (let i = num(c1); i <= num(c2); i++) cobertas.push(i);
  }
  assert.equal(new Set(cobertas).size, cobertas.length);
  assert.equal(a.congelar.linhas, a.filtro);
  assert.equal(a.congelar.colunas, 1);
  assert.equal(a.larguras.length, n);
});
test('nenhuma coluna repetida e títulos curtos o bastante para a planilha', () => {
  for (const comRegional of [false, true]) {
    const nomes = cabecalho(montar(undefined, { comRegional }));
    assert.equal(new Set(nomes).size, nomes.length, nomes.filter((n, i) => nomes.indexOf(n) !== i).join(', '));
    assert.ok(nomes.every(n => n.length <= 42), nomes.filter(n => n.length > 42).join(' | '));
  }
});
test('colunas seguem o cadastro: casa, assistência, trabalhos e avaliação', () => {
  const nomes = cabecalho(montar());
  for (const esperado of ['Centro', 'Situação do cadastro', 'Classificação', 'CNPJ', 'WhatsApp do centro', 'Nível de acessibilidade do espaço',
    'Cidade', 'Nome de quem preside o centro', 'Assistência Espiritual', 'Assistência Espiritual: dias e horários',
    'Evangelização Infantil', 'Pré-Mocidade', 'Mocidade', 'Grupo de Pais', 'Curso de Médiuns', 'Paulo de Tarso',
    'Entrega cestas básicas', 'Apoio à gestante', 'Autoavaliação', 'Avaliação do cadastro'])
    assert.ok(nomes.some(n => n.startsWith(esperado)), esperado + ' em ' + nomes.join(' | '));
  assert.ok(!nomes.some(n => /EAED em Grupo|voluntários|mandato/i.test(n)));
});
test('horários da assistência ficam um por linha dentro da célula', () => {
  const a = montar();
  const i = coluna(a, 'Assistência Espiritual: dias e horários');
  const multi = dados(a).map(l => String(valorDe(l[i]))).find(t => t.includes('\n'));
  assert.ok(multi, 'nenhuma casa com mais de um horário');
  assert.ok(multi.split('\n').every(t => /^\w+ \d\d:\d\d$/.test(t) || /^\p{L}+ \d\d:\d\d$/u.test(t)), multi);
});
test('centro sem entrega do ano aparece como "Falta responder", com os dados mais recentes e o ano deles', () => {
  const a = montar();
  const i = coluna(a, 'Mocidade');
  assert.ok(dados(a).every(l => ['Sim', 'Não'].includes(valorDe(l[i]))));
  const sem = centrosDe(regional.id).find(c => !base.entregas.some(e => e.centroId === c.id && e.ano === 2026));
  const linha = dados(a).find(l => valorDe(l[0]) === sem.nome);
  assert.equal(valorDe(linha[coluna(a, 'Situação do cadastro')]), 'Falta responder');
  assert.equal(valorDe(linha[coluna(a, 'Entregue em')]), '');
  assert.ok(Number(valorDe(linha[coluna(a, 'Dados de')])) < 2026);
});
test('classificação e frequência aparecem depois da análise', () => {
  const a = montar();
  const ana = base.entregas.find(e => e.ano === 2026 && e.analise && centrosDe(regional.id).some(c => c.id === e.centroId));
  const centro = base.centros.find(c => c.id === ana.centroId);
  const l = dados(a).find(x => valorDe(x[0]) === centro.nome);
  assert.equal(valorDe(l[coluna(a, 'Situação do cadastro')]), 'Análise finalizada');
  assert.equal(valorDe(l[coluna(a, 'Classificação')]), ana.analise.situacao);
  assert.equal(valorDe(l[coluna(a, 'Frequente nas reuniões')]), ana.analise.frequente);
});
test('lista da Aliança traz a regional e respeita os centros filtrados', () => {
  const a = montar(base.centros.slice(0, 5), { comRegional: true, titulo: 'Centros' });
  assert.equal(cabecalho(a)[1], 'Regional');
  assert.equal(dados(a).length, 5);
});
test('arquivo e planilha prontos: nome sem acento e conteúdo hostil como texto', () => {
  const r = AEE.planilhaDeCentros({ base, centros: centrosDe(regional.id), titulo: 'Regional ' + regional.nome, ano: 2026 });
  assert.equal(r.arquivo, 'regional-abc_cadastro-2026.xlsx');
  assert.ok(r.bytes.length > 5000);
  const arquivo = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'plan-')), 'a.xlsx');
  fs.writeFileSync(arquivo, r.bytes);
  const py = 'import sys, zipfile, xml.dom.minidom as m\nz=zipfile.ZipFile(sys.argv[1]); assert z.testzip() is None\n[m.parseString(z.read(n)) for n in z.namelist()]\nprint(len(z.namelist()))';
  assert.ok(Number(execFileSync('python3', ['-I', '-c', py, arquivo], { encoding: 'utf8' })) >= 6);
});
