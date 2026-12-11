// @ts-nocheck
import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'fs';
import path from 'path';
import { AEE } from '@/lib/v2';
const HOJE = AEE.HOJE;
const P26 = { de: '2026-01-19', ate: '2026-04-13', regionalId: null };
const memoria = () => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) }; };

test('1: período em andamento é comparado até o mesmo dia do ano anterior', () => {
  const base = AEE.gerarBase(1);
  const ate = AEE.indicadores(base, P26, HOJE).find(i => i.id === 'concluidas');
  const mesmoDia = AEE.recorte(base, { de: '2025-01-19', ate: '2025-03-10', regionalId: null }).entregas.length;
  const anoInteiro = AEE.recorte(base, { de: '2025-01-19', ate: '2025-04-13', regionalId: null }).entregas.length;
  assert.ok(mesmoDia < anoInteiro);
  assert.equal(ate.anterior, mesmoDia);
  assert.equal(ate.comparadoAte, '2025-03-10');
});
test('1: período já encerrado é comparado inteiro', () => {
  const i = AEE.indicadores(AEE.gerarBase(1), { de: '2025-01-19', ate: '2025-04-13', regionalId: null }, HOJE).find(x => x.id === 'concluidas');
  assert.equal(i.comparadoAte, '2024-04-13');
});
test('2: o que está sendo digitado na revisão é guardado sem confirmar', () => {
  const arm = memoria();
  const e = AEE.criarEstado(arm), c = e.base.centros[0].id;
  const parcial = { responsavel: { valores: { nome: 'Meio digit', telefone: '', email: '' } } };
  AEE.revisao.guardarDigitacao(e, c, 'casa', parcial, HOJE);
  const r = AEE.revisao.abrir(AEE.criarEstado(arm), c, HOJE).rascunho;
  assert.deepEqual(r.digitando.casa, parcial);
  assert.deepEqual(r.confirmados, []);
  assert.notEqual(r.respostas.responsavel.valores.nome, 'Meio digit');
});
test('2: confirmar ou descartar limpa a digitação guardada', () => {
  const e = AEE.criarEstado(memoria()), c = e.base.centros[0].id;
  const atual = () => AEE.revisao.abrir(e, c, HOJE).rascunho;
  AEE.revisao.guardarDigitacao(e, c, 'casa', {}, HOJE);
  AEE.revisao.guardarDigitacao(e, c, 'casa', null, HOJE);
  assert.equal((atual().digitando || {}).casa, undefined);
  AEE.revisao.guardarDigitacao(e, c, 'casa', {}, HOJE);
  const respostas = Object.fromEntries(AEE.grupo('casa').topicos.map(id => [id, atual().respostas[id]]));
  assert.ok(AEE.revisao.confirmar(e, c, 'casa', respostas, HOJE).ok);
  assert.equal((atual().digitando || {}).casa, undefined);
});
test('2: fora do período ou depois de entregue, nada é guardado', () => {
  const e = AEE.criarEstado(memoria()), c = e.base.centros[0].id;
  AEE.revisao.guardarDigitacao(e, c, 'casa', {}, '2026-05-01');
  assert.deepEqual(e.rascunhos, {});
});
test('8: pendências informam as regionais com mais centros sem responder, em ordem', () => {
  const r = AEE.QUADROS.find(q => q.id === 'pendencias').calcular(AEE.gerarBase(1), P26);
  const s = r.series.find(x => x.nome === 'Falta responder por regional');
  assert.ok(s.pontos.length > 3);
  assert.ok(s.pontos.every((p, i) => i === 0 || s.pontos[i - 1].valor >= p.valor));
  assert.ok(s.pontos.every(p => p.valor > 0));
  assert.equal(s.pontos.reduce((t, p) => t + p.valor, 0), r.series[0].pontos[0].valor);
});
test('9: paginação mostra 25 por vez e não sai dos limites', () => {
  const lista = Array.from({ length: 60 }, (_, i) => i);
  const p = AEE.paginar(lista, 3, 25);
  assert.deepEqual([p.pagina, p.paginas, p.de, p.ate, p.itens.length], [3, 3, 51, 60, 10]);
  assert.equal(AEE.paginar(lista, 99, 25).pagina, 3);
  assert.equal(AEE.paginar(lista, 0, 25).pagina, 1);
  const vazio = AEE.paginar([], 1, 25);
  assert.deepEqual([vazio.pagina, vazio.paginas, vazio.de, vazio.ate], [1, 1, 0, 0]);
});
test('10: tópico alterado difere do ano anterior; formato e avaliação do cadastro não contam', () => {
  const loc = AEE.topico('localizacao'), m = AEE.topico('mocidade'), av = AEE.topico('avaliacao');
  assert.equal(AEE.topicoAlterado(loc, { valores: { cep: 5 } }, { valores: { cep: '5' } }), false);
  assert.equal(AEE.topicoAlterado(loc, { valores: { cep: '5' } }, { valores: { cep: '6' } }), true);
  assert.equal(AEE.topicoAlterado(loc, { valores: {} }, { valores: { endereco: '' } }), false);
  assert.equal(AEE.topicoAlterado(m, { oferece: false, valores: {} }, { oferece: true, valores: {} }), true);
  assert.equal(AEE.topicoAlterado(m, { oferece: false, valores: {} }, { oferece: false, valores: {} }), false);
  assert.equal(AEE.topicoAlterado(av, { valores: { nota: 'Ótimo' } }, { valores: {} }), false);
});
test('3: textos secundários têm contraste mínimo de 4,5:1 nos fundos usados', () => {
  const css = fs.readFileSync(path.join(process.cwd(), 'lib', 'v2', 'estilos', 'tema.css'), 'utf8');
  const cor = nome => new RegExp('--' + nome + ':\\s*(#[0-9a-f]{6})', 'i').exec(css)[1];
  const lum = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255)
    .map(v => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
    .reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
  const razao = (a, b) => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05);
  for (const texto of ['tinta', 'tinta-2', 'tinta-3'])
    for (const fundo of [cor('solido'), cor('fundo'), cor('fundo-lateral'), cor('realce')])
      assert.ok(razao(cor(texto), fundo) >= 4.5, texto + ' em ' + fundo + ' = ' + razao(cor(texto), fundo).toFixed(2));
});
test('3: nenhum texto menor que 12px nas folhas de estilo', () => {
  for (const arquivo of ['tema.css', 'telas.css']) {
    const css = fs.readFileSync(path.join(process.cwd(), 'lib', 'v2', 'estilos', arquivo), 'utf8');
    for (const [trecho, valor, unidade] of css.matchAll(/font-size:\s*([\d.]+)(rem|px)/g))
      assert.ok(Number(valor) * (unidade === 'rem' ? 16 : 1) >= 12, arquivo + ': ' + trecho);
  }
});

test('atendimentos: um por linha, em ordem, só quando a casa oferece', () => {
  const r = AEE.respostasVazias({});
  assert.deepEqual(AEE.atendimentos(r), []);
  r.assistencia = { oferece: true, valores: { agendas: [
    { dia: 'Quarta-feira', hora: '15:00' }, { dia: 'Segunda-feira', hora: '15:00' }, { dia: 'Segunda-feira', hora: '09:00' }] } };
  assert.deepEqual(AEE.atendimentos(r), ['Segunda 09:00', 'Segunda 15:00', 'Quarta 15:00']);
  r.assistencia.oferece = false;
  assert.deepEqual(AEE.atendimentos(r), []);
});
test('o cadastro não tem mais lista de pessoas', () => {
  assert.equal(AEE.gerarBase(1).pessoas, undefined);
  const e = AEE.criarEstado(memoria());
  assert.equal(e.base.pessoas, undefined);
});
