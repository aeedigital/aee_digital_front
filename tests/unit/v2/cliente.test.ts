// @ts-nocheck
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { AEE } from '@/lib/v2';

const memoria = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), m }; };
const resp = (status, corpo) => ({ ok: status >= 200 && status < 300, status, text: async () => (corpo === undefined ? '' : JSON.stringify(corpo)) });
const LOGIN = { token: 't0k3n', expiraEm: '2999-01-01T00:00:00.000Z', perfil: 'presidente', escopo: 'c9', passId: 'p1', grupos: ['presidente'] };

function novo(respostas, extra = {}) {
  const chamadas = [];
  const fetchFn = async (url, op) => { chamadas.push({ url, op }); const r = respostas.shift(); if (r instanceof Error) throw r; return r; };
  const arm = memoria();
  const cliente = AEE.criarCliente({ apiUrl: 'https://api.exemplo/', fetchFn, armazenamento: arm, ...extra });
  return { cliente, chamadas, arm };
}

test('entrar guarda só o token e traduz presidente em centro; a senha nunca é guardada', async () => {
  const { cliente, chamadas, arm } = novo([resp(201, LOGIN)]);
  const s = await cliente.entrar('casa', 'segredo');
  assert.equal(chamadas[0].url, 'https://api.exemplo/auth/login');
  assert.deepEqual(s, { papel: 'presidente', ate: '2999-01-01', passId: 'p1', perfil: 'centro', centroId: 'c9' });
  assert.ok(![...arm.m.values()].some((v) => v.includes('segredo')));
  assert.equal(cliente.sessao().centroId, 'c9');
});

test('perfis: coord_regional vira coordenador; os demais viram admin', async () => {
  for (const [perfil, esperado] of [['coord_regional', 'coordenador'], ['admin', 'admin'], ['coord_geral', 'admin'], ['rootmaster', 'admin']]) {
    const { cliente } = novo([resp(201, { ...LOGIN, perfil, escopo: 'r1' })]);
    assert.equal((await cliente.entrar('u', 's')).perfil, esperado);
  }
});

test('as chamadas levam o token; 401 apaga a sessão e avisa; rede caída vira erro claro', async () => {
  let expirou = 0;
  const { cliente, chamadas } = novo([resp(201, LOGIN), resp(200, { ok: 1 }), resp(401, { message: 'x' }), new Error('offline')]);
  cliente.aoExpirar(() => { expirou++; });
  await cliente.entrar('u', 's');
  await cliente.chamar('GET', '/v2/dados');
  assert.equal(chamadas[1].op.headers.Authorization, 'Bearer t0k3n');
  await assert.rejects(cliente.chamar('GET', '/v2/dados'), (e) => e.status === 401);
  assert.equal(expirou, 1);
  assert.equal(cliente.sessao(), null);
  await assert.rejects(cliente.chamar('GET', '/x'), (e) => e.status === 0 && /conexão/.test(e.message));
});

test('login errado (401) não dispara "sessão expirada"; mensagem do servidor chega à tela', async () => {
  let expirou = 0;
  const { cliente } = novo([resp(401, { message: { message: 'Usuário ou senha inválidos' } }), resp(429, { message: 'Muitas tentativas. Aguarde alguns minutos.' })]);
  cliente.aoExpirar(() => { expirou++; });
  await assert.rejects(cliente.entrar('u', 'x'), (e) => e.status === 401 && e.message === 'Usuário ou senha inválidos');
  await assert.rejects(cliente.entrar('u', 'x'), (e) => e.status === 429);
  assert.equal(expirou, 0);
});

test('sessão com token vencido não vale', async () => {
  const { cliente } = novo([resp(201, { ...LOGIN, expiraEm: '2020-01-01T00:00:00.000Z' })]);
  await cliente.entrar('u', 's');
  assert.equal(cliente.sessao(), null);
});
