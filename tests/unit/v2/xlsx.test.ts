// @ts-nocheck
import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { execFileSync } from 'child_process';
import { AEE } from '@/lib/v2';

// abre o arquivo com o zipfile do Python e confere cada parte como XML
function abrir(bytes) {
  const arquivo = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'xlsx-')), 'a.xlsx');
  fs.writeFileSync(arquivo, bytes);
  const py = `
import sys, json, zipfile, xml.dom.minidom
z = zipfile.ZipFile(sys.argv[1])
assert z.testzip() is None
partes = {}
for n in z.namelist():
    t = z.read(n).decode('utf-8')
    xml.dom.minidom.parseString(t)
    partes[n] = t
print(json.dumps(partes))`;
  return JSON.parse(execFileSync('python3', ['-I', '-c', py, arquivo], { encoding: 'utf8', maxBuffer: 1e8 }));
}

test('texto perigoso continua texto e número continua número', () => {
  const p = abrir(AEE.criarXlsx([{ nome: 'Dados', linhas: [['=1+1 <a> & "b"\n\u0001fim', 3, null]] }]));
  const folha = p['xl/worksheets/sheet1.xml'];
  assert.ok(!folha.includes('<f>'));
  assert.ok(!folha.includes('\u0001'));
  assert.ok(folha.includes('=1+1 &lt;a&gt; &amp; &quot;b&quot;\nfim'));
  assert.ok(folha.includes('<c r="B1"><v>3</v></c>'));
  assert.equal((folha.match(/inlineStr/g) || []).length, 1);
});
test('nomes de aba longos, repetidos e com caracteres proibidos saem válidos e distintos', () => {
  const nome = 'Um nome de aba muito comprido [com]: proibidos */?\\';
  const p = abrir(AEE.criarXlsx([{ nome, linhas: [['a']] }, { nome, linhas: [['b']] }]));
  const nomes = [...p['xl/workbook.xml'].matchAll(/<sheet name="([^"]*)"/g)].map(m => m[1]);
  assert.equal(new Set(nomes.map(n => n.toLowerCase())).size, 2);
  assert.ok(nomes.every(n => n.length <= 31 && !/[\[\]:*?\/\\]/.test(n)));
});
test('coluna depois de Z usa duas letras', () => {
  const p = abrir(AEE.criarXlsx([{ nome: 'x', linhas: [Array.from({ length: 28 }, (_, i) => i)] }]));
  assert.ok(p['xl/worksheets/sheet1.xml'].includes('r="AB1"'));
});
test('planilha do quadro traz título, período, regional e cabeçalho, mesmo sem linhas', () => {
  const r = { series: [], colunas: ['Regional', 'Total'], linhas: [] };
  const out = AEE.planilhaDoQuadro('Revisões por dia', { de: '2026-01-19', ate: '2026-04-13' }, null, r);
  assert.equal(out.arquivo, 'revisoes-por-dia_2026-01-19_a_2026-04-13.xlsx');
  const folha = abrir(out.bytes)['xl/worksheets/sheet1.xml'];
  for (const t of ['Revisões por dia', 'Período: 19/01/2026 até 13/04/2026', 'Regional: Todas', 'Total']) assert.ok(folha.includes(t), t);
  const comRegional = AEE.planilhaDoQuadro('X', { de: '2026-01-19', ate: '2026-04-13' }, 'ABC', r);
  assert.ok(abrir(comRegional.bytes)['xl/worksheets/sheet1.xml'].includes('Regional: ABC'));
});

// confere a estrutura de uma planilha formatada, sem depender de programa externo
function estrutura(bytes) {
  const arquivo = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'xlsx-')), 'e.xlsx');
  fs.writeFileSync(arquivo, bytes);
  const py = `
import sys, json, zipfile, re
import xml.dom.minidom as md
z = zipfile.ZipFile(sys.argv[1])
folha = md.parseString(z.read('xl/worksheets/sheet1.xml'))
ordem = [n.tagName for n in folha.documentElement.childNodes if n.nodeType == 1]
estilos = md.parseString(z.read('xl/styles.xml'))
xfs = estilos.getElementsByTagName('cellXfs')[0].getElementsByTagName('xf')
usados = sorted({int(c.getAttribute('s')) for c in folha.getElementsByTagName('c') if c.getAttribute('s')})
mesclas = [m.getAttribute('ref') for m in folha.getElementsByTagName('mergeCell')]
painel = folha.getElementsByTagName('pane')
filtro = folha.getElementsByTagName('autoFilter')
print(json.dumps({
  'ordem': ordem, 'estilosDeclarados': len(xfs), 'estilosUsados': usados, 'mesclas': mesclas,
  'painel': dict(painel[0].attributes.items()) if painel else None,
  'filtro': filtro[0].getAttribute('ref') if filtro else None,
  'larguras': [dict(c.attributes.items()) for c in folha.getElementsByTagName('col')],
  'tipos': sorted({n for n in re.findall(r'<(?:font|fill|border)\\b', z.read('xl/styles.xml').decode())}),
  'conteudo': z.read('[Content_Types].xml').decode(), 'rels': z.read('xl/_rels/workbook.xml.rels').decode(),
}))`;
  return JSON.parse(execFileSync('python3', ['-I', '-c', py, arquivo], { encoding: 'utf8', maxBuffer: 1e8 }));
}

test('planilha formatada: painel congelado, filtro, mesclagem, larguras e estilos válidos', () => {
  const linhas = [
    [{ v: 'Título', e: 'titulo' }],
    [],
    [{ v: 'Grupo A', e: 'grupo' }, '', { v: 'Grupo B', e: 'grupo2' }],
    [{ v: 'Nome', e: 'cabecalho' }, { v: 'Sim', e: 'cabecalho' }, { v: 'Obs', e: 'cabecalho' }],
    [{ v: 'Casa 1\nlinha 2', e: 'dado' }, { v: 'Sim', e: 'centro' }, 5],
  ];
  const e = estrutura(AEE.criarXlsx([{ nome: 'Teste', linhas, congelar: { linhas: 4, colunas: 1 }, filtro: 4, mesclar: ['A3:B3'], larguras: [30, 10, 12] }]));
  assert.deepEqual(e.ordem, ['sheetViews', 'sheetFormatPr', 'cols', 'sheetData', 'autoFilter', 'mergeCells']);
  assert.deepEqual(e.painel, { xSplit: '1', ySplit: '4', topLeftCell: 'B5', activePane: 'bottomRight', state: 'frozen' });
  assert.equal(e.filtro, 'A4:C4');
  assert.deepEqual(e.mesclas, ['A3:B3']);
  assert.equal(e.larguras.length, 3);
  assert.ok(e.larguras.every(c => Number(c.width) > 0 && c.customWidth === '1'));
  assert.ok(e.estilosUsados.length >= 4);
  assert.ok(e.estilosUsados.every(i => i < e.estilosDeclarados));
  assert.ok(e.conteudo.includes('styles+xml') && e.rels.includes('styles.xml'));
});
test('célula com estilo continua texto seguro e quebra linha preservada', () => {
  const p = abrir(AEE.criarXlsx([{ nome: 'x', linhas: [[{ v: '=1+1\nsegunda <linha>', e: 'dado' }]] }]));
  const folha = p['xl/worksheets/sheet1.xml'];
  assert.ok(!folha.includes('<f>'));
  assert.ok(folha.includes('=1+1\nsegunda &lt;linha&gt;'));
  assert.match(folha, /<c r="A1" s="\d+" t="inlineStr">/);
});
test('sem opções de formatação, a planilha sai como antes', () => {
  const p = abrir(AEE.criarXlsx([{ nome: 'x', linhas: [['a', 1]] }]));
  assert.ok(!p['xl/worksheets/sheet1.xml'].includes('<pane'));
  assert.ok(!p['xl/worksheets/sheet1.xml'].includes('autoFilter'));
});
