// @ts-nocheck
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { AEE } from '@/lib/v2';

test('CNPJ confere dígitos verificadores', () => {
  assert.equal(AEE.cnpjValido('11.222.333/0001-81'), true);
  assert.equal(AEE.cnpjValido('11222333000181'), true);
  assert.equal(AEE.cnpjValido('11.222.333/0001-82'), false);
  assert.equal(AEE.cnpjValido('00.000.000/0000-00'), false);
  assert.equal(AEE.cnpjValido('123'), false);
});

test('CNPJ é opcional, mas se vier tem que ser válido', () => {
  const t = AEE.GRUPOS ? AEE.TOPICOS.find((x) => x.id === 'centro') : null;
  const base = { regional: 'r01', nome: 'A', apelido: 'B', acessibilidade: 'Total', autorizaSite: true };
  assert.equal(AEE.validarTopico(t, { valores: { ...base, cnpj: '' } }).cnpj, undefined);
  assert.equal(AEE.validarTopico(t, { valores: { ...base, cnpj: '11.222.333/0001-81' } }).cnpj, undefined);
  assert.match(AEE.validarTopico(t, { valores: { ...base, cnpj: '11.222.333/0001-82' } }).cnpj, /CNPJ inválido/);
});

test('dados de demonstração têm CNPJ válido', () => {
  const base = AEE.gerarBase(1);
  const cnpjs = base.entregas.map((e) => e.respostas.centro.valores ? e.respostas.centro.valores.cnpj : e.respostas.centro.cnpj).filter(Boolean);
  assert.ok(cnpjs.length > 0);
  assert.ok(cnpjs.every((c) => AEE.cnpjValido(c)));
});
