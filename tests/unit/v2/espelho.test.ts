// @ts-nocheck
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { AEE } from '@/lib/v2';
const HOJE = AEE.HOJE;

// o espelho troca funções globais; guarda e devolve as originais para não vazar entre testes
const ORIGINAIS = { ...AEE.revisao };
const EDITAR = AEE.editarComoAdmin;
const ANALISAR = AEE.dados.analisar;
function restaurar() { Object.assign(AEE.revisao, ORIGINAIS); AEE.editarComoAdmin = EDITAR; AEE.dados.analisar = ANALISAR; }

const memoria = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; };

function montar({ falharEm } = {}) {
  restaurar();
  const estado = AEE.criarEstado(memoria());
  const chamadas = [];
  const centro = estado.base.centros[0];
  const anterior = estado.base.entregas.find((e) => e.centroId === centro.id && e.ano === 2025);
  const cliente = { chamar: async (metodo, caminho, corpo) => {
    chamadas.push([metodo, caminho, corpo]);
    if (falharEm && `${metodo} ${caminho}`.includes(falharEm)) { const e = new Error('Servidor recusou'); e.status = 409; throw e; }
    if (metodo === 'GET' && caminho.endsWith('/revisao')) {
      return { situacao: 'aberta', rascunho: { ano: 2026, confirmados: [], respostas: AEE.copia(anterior.respostas), finalizadaEm: null },
        contexto: { centro, regionais: estado.base.regionais, periodos: estado.base.periodos, entregas: [] } };
    }
    return {};
  } };
  const avisos = [];
  const espelho = AEE.ligarApi(estado, cliente, { aviso: (m) => avisos.push(m), aoRefazer: () => avisos.push('refeito') });
  return { estado, chamadas, espelho, avisos, centro };
}
const rascunho = (e, c) => AEE.revisao.abrir(e, c, HOJE).rascunho;
const respostasDo = (r, g) => Object.fromEntries(AEE.grupo(g).topicos.map((id) => [id, AEE.copia(r.respostas[id])]));

test('confirmar uma etapa válida chama o servidor com as respostas; inválida não chama', async () => {
  const { estado, chamadas, espelho, centro } = montar();
  const ruim = respostasDo(rascunho(estado, centro.id), 'casa');
  ruim.responsavel.valores.nome = '';
  assert.equal(AEE.revisao.confirmar(estado, centro.id, 'casa', ruim, HOJE).ok, false);
  await espelho.esperar();
  assert.equal(chamadas.length, 0);
  const boa = respostasDo(rascunho(estado, centro.id), 'casa');
  assert.equal(AEE.revisao.confirmar(estado, centro.id, 'casa', boa, HOJE).ok, true);
  await espelho.esperar();
  assert.deepEqual(chamadas.map((c) => [c[0], c[1], c[2] && c[2].confirmar]), [['PUT', `/v2/centros/${centro.id}/rascunho/casa`, true]]);
});

test('o fluxo inteiro vira chamadas em ordem: etapas, entrega, atualização', async () => {
  const { estado, chamadas, espelho, centro } = montar();
  for (const g of AEE.GRUPOS) assert.ok(AEE.revisao.confirmar(estado, centro.id, g.id, respostasDo(rascunho(estado, centro.id), g.id), HOJE).ok);
  assert.ok(AEE.revisao.finalizar(estado, centro.id, HOJE).ok);
  assert.ok(AEE.revisao.atualizar(estado, centro.id, HOJE).ok);
  AEE.revisao.descartarAtualizacao(estado, centro.id);
  await espelho.esperar();
  const rotulos = chamadas.map((c) => c[0] + ' ' + c[1].replace('/v2/centros/' + centro.id, ''));
  assert.deepEqual(rotulos.slice(-3), ['POST /entrega', 'POST /atualizacao', 'DELETE /atualizacao']);
  assert.equal(rotulos.filter((r) => r.startsWith('PUT')).length, AEE.GRUPOS.length);
});

test('digitações seguidas da mesma etapa viram uma chamada só, com o texto mais novo', async () => {
  const { estado, chamadas, espelho, centro } = montar();
  const r1 = respostasDo(rascunho(estado, centro.id), 'casa');
  const r2 = AEE.copia(r1); r2.responsavel.valores.nome = 'Digitado por último';
  AEE.revisao.guardarDigitacao(estado, centro.id, 'casa', r1, HOJE);
  AEE.revisao.guardarDigitacao(estado, centro.id, 'casa', r2, HOJE);
  await espelho.esperar();
  assert.equal(chamadas.length, 1);
  assert.equal(chamadas[0][2].respostas.responsavel.valores.nome, 'Digitado por último');
  assert.equal(chamadas[0][2].confirmar, false);
});

test('servidor recusa: avisa, recarrega do servidor e refaz a tela', async () => {
  const { estado, chamadas, espelho, avisos, centro } = montar({ falharEm: 'PUT' });
  await espelho.hidratar({ perfil: 'centro', centroId: centro.id }); // como no login
  chamadas.length = 0;
  assert.ok(AEE.revisao.confirmar(estado, centro.id, 'casa', respostasDo(rascunho(estado, centro.id), 'casa'), HOJE).ok);
  await espelho.esperar();
  assert.ok(avisos.includes('Servidor recusou'));
  assert.ok(avisos.includes('refeito'));
  assert.ok(chamadas.some((c) => c[0] === 'GET' && c[1].endsWith('/revisao')), 'recarregou');
});

test('hidratar o centro monta a base só com o que o servidor mandou', async () => {
  const { estado, espelho, centro } = montar();
  await espelho.hidratar({ perfil: 'centro', centroId: centro.id });
  assert.equal(estado.base.centros.length, 1);
  assert.equal(estado.base.entregas.length, 0);
  assert.ok(estado.rascunhos[centro.id]);
});

test('análise do coordenador também vai ao servidor', async () => {
  const { estado, chamadas, espelho, centro } = montar();
  const entrega = estado.base.entregas.find((e) => e.centroId === centro.id && e.ano === 2025);
  delete entrega.analise;
  AEE.dados.analisar(estado, centro, entrega, { situacao: 'Integrada', frequente: 'Sim' }, HOJE);
  await espelho.esperar();
  assert.deepEqual(chamadas[0], ['POST', `/v2/centros/${centro.id}/analise`, { situacao: 'Integrada', frequente: 'Sim', ano: 2025 }]);
  assert.equal(entrega.analise.situacao, 'Integrada');
});

import { afterAll } from 'vitest';
afterAll(restaurar);
