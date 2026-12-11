// @ts-nocheck
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { AEE } from '@/lib/v2';

test('máscaras de CNPJ, CEP e telefone enquanto digita', () => {
  assert.equal(AEE.aplicarMascara('cnpj', '11222333000181'), '11.222.333/0001-81');
  assert.equal(AEE.aplicarMascara('cnpj', '1122'), '11.22');
  assert.equal(AEE.aplicarMascara('cep', '13010000'), '13010-000');
  assert.equal(AEE.aplicarMascara('tel', '19'), '(19');
  assert.equal(AEE.aplicarMascara('tel', '1932345678'), '(19) 3234-5678');
  assert.equal(AEE.aplicarMascara('tel', '19991234567'), '(19) 99123-4567');
});

test('telefone de fora do país (começa com +) não leva máscara; outros tipos ficam como estão', () => {
  assert.equal(AEE.aplicarMascara('tel', '+351 912 345 678'), '+351 912 345 678');
  assert.equal(AEE.aplicarMascara('texto', 'abc 123'), 'abc 123');
});
