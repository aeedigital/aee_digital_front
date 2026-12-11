// @ts-nocheck
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { AEE } from '@/lib/v2';
const base = AEE.gerarBase(1);
const P26 = { de: '2026-01-19', ate: '2026-04-13', regionalId: null };
const quadro = (id, b = base, f = P26) => AEE.QUADROS.find(q => q.id === id).calcular(b, f);
const ind = (id, b = base, f = P26) => AEE.indicadores(b, f).find(i => i.id === id);

function mini() {
  const centro = (id, regionalId, status) => ({ id, nome: id, apelido: id, regionalId, status });
  const entrega = (centroId, ano, entregueEm, bazar, origem = 'revisao') => {
    const respostas = AEE.respostasVazias({ regionalId: null });
    respostas.outros = { valores: { cestas: bazar > 9, gestante: false } };
    return { centroId, ano, entregueEm, respostas, analise: null, origem };
  };
  return {
    regionais: [{ id: 'a', nome: 'A', pais: 'Brasil' }, { id: 'b', nome: 'B', pais: 'Brasil' }],
    centros: [centro('x', 'a', 'Integrada'), centro('y', 'a', 'Inscrita'), centro('z', 'b', 'Pendente'),
      centro('i', 'b', 'Inativa'), centro('s', null, 'Pendente')],
    entregas: [entrega('x', 2025, '2025-02-01', 10), entrega('x', 2026, '2026-01-19', 12),
      entrega('y', 2026, '2026-04-13', 8), entrega('z', 2026, '2026-04-14', 99), entrega('z', 2026, '2026-02-02', 50, 'admin'),
      entrega('i', 2026, '2026-02-02', 70)],
    periodos: [], alteracoes: [],
  };
}

test('9 quadros e 6 indicadores na ordem', () => {
  assert.deepEqual(AEE.QUADROS.map(q => q.id), ['porDia', 'respostas', 'progresso', 'composicao', 'trabalhos', 'outros', 'acessibilidade', 'avaliacoes', 'pendencias']);
  assert.deepEqual(AEE.indicadores(base, P26).map(i => i.id),
    ['total', 'concluidas', 'pendentes', 'percentual', 'integradas', 'inscritas']);
});
test('contas fecham na base completa', () => {
  assert.equal(ind('total').valor, 350);
  assert.equal(ind('concluidas').valor + ind('pendentes').valor, 350);
  assert.equal(quadro('porDia').series[0].pontos.reduce((s, p) => s + p.valor, 0), ind('concluidas').valor);
});
test('base mínima: limites do período, ativos, origem admin e ano anterior', () => {
  const b = mini();
  assert.equal(ind('total', b).valor, 3);
  assert.equal(ind('concluidas', b).valor, 2);
  assert.deepEqual(quadro('outros', b).linhas.map(l => l.slice(0, 2)), [['Entrega de cestas básicas', 1], ['Apoio à gestante', 0]]);
  assert.equal(ind('percentual', b).valor, 67);
  assert.equal(ind('concluidas', b).anterior, 1);
  assert.equal(ind('integradas', b).valor, 1);
  assert.deepEqual(quadro('composicao', b).linhas, [['A', 1, 1, 0, 2], ['B', 0, 0, 1, 1]]);
  assert.deepEqual(quadro('pendencias', b).linhas.map(l => [l[1], l[2]]),
    [['x', 'Aguarda análise do coordenador'], ['y', 'Aguarda análise do coordenador'], ['z', 'Falta responder']]);
});
test('filtro por regional restringe', () => {
  const f = { ...P26, regionalId: base.regionais[0].id };
  assert.equal(ind('total', base, f).valor, 33);
  assert.equal(quadro('progresso', base, f).linhas.length, 1);
  assert.ok(quadro('pendencias', base, f).linhas.every(l => l[0] === 'ABC'));
});
test('toda tabela é retangular', () => {
  for (const q of AEE.QUADROS) {
    const r = q.calcular(base, P26);
    assert.ok(r.linhas.length > 0, q.id);
    assert.ok(r.linhas.every(l => l.length === r.colunas.length), q.id);
  }
});
test('período sem entregas: zeros, sem NaN, null ou infinito', () => {
  const f = { de: '2030-01-01', ate: '2030-01-31', regionalId: null };
  assert.equal(ind('concluidas', base, f).valor, 0);
  assert.equal(ind('percentual', base, f).valor, 0);
  assert.equal(ind('concluidas', base, f).anterior, null);
  for (const i of AEE.indicadores(base, f)) assert.ok(Number.isFinite(i.valor), i.id);
  for (const q of AEE.QUADROS) {
    const r = q.calcular(base, f);
    for (const s of r.series) for (const p of s.pontos) assert.ok(Number.isFinite(p.valor), q.id);
    for (const l of r.linhas) for (const v of l) assert.ok(typeof v === 'string' || Number.isFinite(v), q.id);
  }
});
test('acessibilidade conta os quatro níveis entre as revisões do período', () => {
  const r = quadro('acessibilidade');
  assert.deepEqual(r.linhas.map(l => l[0]), ['Total', 'Parcial', 'Limitado', 'Não acessível']);
  assert.ok(r.linhas.every(l => l[1] > 0));
  assert.equal(r.linhas.reduce((s, l) => s + l[1], 0), ind('concluidas').valor);
});

test('evolução: acumulado dia a dia do período contra o mesmo trecho do ano anterior', () => {
  const r = AEE.evolucao(base, P26, AEE.HOJE, 'concluidas');
  const atual = r.series[0].pontos;
  assert.equal(atual[0].rotulo, '19/01/2026');
  assert.equal(atual[atual.length - 1].rotulo, '10/03/2026'); // período em andamento termina hoje
  assert.ok(atual.every((p, i) => i === 0 || p.valor >= atual[i - 1].valor)); // acumulado nunca cai
  const ind = AEE.indicadores(base, P26, AEE.HOJE).find((i) => i.id === 'concluidas');
  assert.equal(atual[atual.length - 1].valor, ind.valor); // fecha com o número do card
  assert.equal(r.series[1].pontos.length, atual.length);
  assert.equal(r.series[1].pontos[r.series[1].pontos.length - 1].valor, ind.anterior);
});

test('evolução de pendentes cai e fecha com o card', () => {
  const r = AEE.evolucao(base, P26, AEE.HOJE, 'pendentes');
  const ind = AEE.indicadores(base, P26, AEE.HOJE).find((i) => i.id === 'pendentes');
  const p = r.series[0].pontos;
  assert.equal(p[p.length - 1].valor, ind.valor);
  assert.ok(p[0].valor >= p[p.length - 1].valor);
});
