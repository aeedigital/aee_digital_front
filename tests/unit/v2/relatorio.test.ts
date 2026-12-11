// @ts-nocheck
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { AEE } from '@/lib/v2';

const base = () => ({
  regionais: [{ id: 'r1', nome: 'ABC', pais: 'Brasil' }, { id: 'r2', nome: 'Campinas', pais: 'Brasil' }],
  centros: [
    { id: 'a', nome: 'Alfa', apelido: 'A', regionalId: 'r1', status: 'Integrada' },
    { id: 'b', nome: 'Beta', apelido: 'B', regionalId: 'r1', status: 'Inscrita' },
    { id: 'c', nome: 'Gama', apelido: 'G', regionalId: 'r2', status: 'Pendente' },
    { id: 'd', nome: 'Delta', apelido: 'D', regionalId: 'r2', status: 'Inativa' },
  ],
  periodos: [{ ano: 2026, de: '2026-01-19', ate: '2026-12-31' }],
  entregas: [
    { centroId: 'a', ano: 2026, entregueEm: '2026-02-01', respostas: {}, analise: { situacao: 'Integrada', frequente: 'Sim', finalizadaEm: '2026-03-01' }, origem: 'revisao' },
    { centroId: 'b', ano: 2026, entregueEm: '2026-02-02', respostas: {}, analise: null, origem: 'revisao' },
    { centroId: 'a', ano: 2025, entregueEm: '2025-02-01', respostas: {}, analise: null, origem: 'revisao' },
  ],
  alteracoes: [],
});

test('relatório: situação do cadastro de cada centro ativo no ano', () => {
  const l = AEE.linhasDoRelatorio(base(), { regionalId: '', ano: 2026 });
  assert.deepStrictEqual(l.map((x) => x.texto[1]), ['Alfa', 'Beta', 'Gama']); // inativa fica fora
  assert.deepStrictEqual(l.map((x) => x.texto[2]), ['Análise finalizada', 'Aguarda análise', 'Falta responder']);
  assert.deepStrictEqual(l[0].texto.slice(3), ['Integrada', 'Sim', '2026-02-01']);
  assert.strictEqual(l[2].texto[3], 'Pendente'); // sem análise, vale a situação cadastrada
});

test('relatório: filtra por regional e por ano', () => {
  assert.strictEqual(AEE.linhasDoRelatorio(base(), { regionalId: 'r2', ano: 2026 }).length, 1);
  const antigo = AEE.linhasDoRelatorio(base(), { regionalId: 'r1', ano: 2025 });
  assert.deepStrictEqual(antigo.map((x) => x.texto[2]), ['Aguarda análise', 'Falta responder']);
});
