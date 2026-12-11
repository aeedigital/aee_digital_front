// @ts-nocheck
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { AEE } from '@/lib/v2';

function memoria(inicial = {}) {
  const m = new Map(Object.entries(inicial));
  return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) };
}
const novo = (arm = memoria()) => AEE.criarEstado(arm);
const centro = e => e.base.centros.find(c => c.regionalId && c.id !== AEE.CENTRO_DEMO);
const HOJE = AEE.HOJE;

test('sha256 confere com os valores de referência', () => {
  assert.equal(AEE.sha256(''), 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
  assert.equal(AEE.sha256('abc'), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  assert.equal(AEE.sha256('Aliança'), AEE.sha256('Aliança'));
  assert.notEqual(AEE.sha256('a'), AEE.sha256('b'));
});
test('código: 32 bytes aleatórios em base64url, sem repetir', () => {
  const t = AEE.novoToken();
  assert.match(t, /^[A-Za-z0-9_-]{43}$/);
  const muitos = new Set(Array.from({ length: 200 }, () => AEE.novoToken()));
  assert.equal(muitos.size, 200);
  let pedidos = 0;
  AEE.novoToken(n => { pedidos = n; return new Uint8Array(n); });
  assert.equal(pedidos, 32);
});
test('gerar guarda só o hash, vale 7 dias e substitui o link anterior', () => {
  const e = novo(), c = centro(e);
  const a = AEE.acessos.gerar(e, c.id, 'Coordenador ABC', HOJE);
  assert.equal(a.registro.validoAte, AEE.somarDias(HOJE, 7));
  assert.ok(!JSON.stringify(e.acessos).includes(a.token));
  assert.equal(a.registro.hash, AEE.sha256(a.token));
  const b = AEE.acessos.gerar(e, c.id, 'Coordenador ABC', HOJE);
  assert.notEqual(a.token, b.token);
  assert.equal(AEE.acessos.consultar(e, a.token, HOJE).situacao, 'revogado');
  assert.equal(AEE.acessos.consultar(e, b.token, HOJE).situacao, 'valido');
  assert.equal(AEE.acessos.gerar(e, 'zzz', 'x', HOJE), null);
});
test('consultar (abrir a página) não gasta o link; códigos inválidos são recusados', () => {
  const e = novo(), c = centro(e);
  const { token } = AEE.acessos.gerar(e, c.id, 'x', HOJE);
  for (let i = 0; i < 3; i++) assert.equal(AEE.acessos.consultar(e, token, HOJE).situacao, 'valido');
  assert.equal(AEE.acessos.consultar(e, token, HOJE).centro.id, c.id);
  for (const ruim of ['', 'abc', null, undefined, 42, token.slice(0, -1), token + 'x', '../../x', '<script>'])
    assert.equal(AEE.acessos.consultar(e, ruim, HOJE).situacao, 'invalido', String(ruim));
});
test('consumir libera um acesso de 30 dias só para aquele centro e gasta o link', () => {
  const e = novo(), c = centro(e);
  const { token } = AEE.acessos.gerar(e, c.id, 'x', HOJE);
  const r = AEE.acessos.consumir(e, token, HOJE);
  assert.equal(r.ok, true);
  assert.deepEqual(r.sessao, { perfil: 'centro', centroId: c.id, ate: AEE.somarDias(HOJE, 30), origem: 'link' });
  const depois = AEE.acessos.consumir(e, token, HOJE);
  assert.deepEqual([depois.ok, depois.situacao], [false, 'usado']);
  assert.equal(AEE.acessos.consultar(e, token, HOJE).situacao, 'usado');
});
test('link expira depois de 7 dias sem ser aberto', () => {
  const e = novo(), c = centro(e);
  const { token } = AEE.acessos.gerar(e, c.id, 'x', HOJE);
  assert.equal(AEE.acessos.consultar(e, token, AEE.somarDias(HOJE, 7)).situacao, 'valido');
  const tarde = AEE.somarDias(HOJE, 8);
  assert.equal(AEE.acessos.consultar(e, token, tarde).situacao, 'expirado');
  assert.deepEqual([AEE.acessos.consumir(e, token, tarde).ok, AEE.acessos.consumir(e, token, tarde).situacao], [false, 'expirado']);
});
test('acesso do aparelho vale 30 dias', () => {
  const e = novo(), c = centro(e);
  const { sessao } = AEE.acessos.consumir(e, AEE.acessos.gerar(e, c.id, 'x', HOJE).token, HOJE);
  assert.equal(AEE.acessos.sessaoValida(sessao, AEE.somarDias(HOJE, 30)), true);
  assert.equal(AEE.acessos.sessaoValida(sessao, AEE.somarDias(HOJE, 31)), false);
  assert.equal(AEE.acessos.sessaoValida({ perfil: 'admin' }, HOJE), true);
  assert.equal(AEE.acessos.sessaoValida({ perfil: 'centro', centroId: 'c001' }, HOJE), true);
  assert.equal(AEE.acessos.sessaoValida(null, HOJE), false);
});
test('estado do acesso de cada centro, para a lista da regional', () => {
  const e = novo(), c = centro(e);
  const rotulo = d => AEE.acessos.estadoDoCentro(e, c.id, d).codigo;
  assert.equal(rotulo(HOJE), 'sem');
  const { token } = AEE.acessos.gerar(e, c.id, 'x', HOJE);
  assert.equal(rotulo(HOJE), 'aguardando');
  assert.equal(rotulo(AEE.somarDias(HOJE, 9)), 'expirado');
  AEE.acessos.consumir(e, token, AEE.somarDias(HOJE, 2));
  assert.equal(rotulo(AEE.somarDias(HOJE, 3)), 'aberto');
  assert.equal(AEE.acessos.estadoDoCentro(e, c.id, AEE.somarDias(HOJE, 3)).rotulo, 'Aberto em 12/03/2026');
  assert.equal(rotulo(AEE.somarDias(HOJE, 33)), 'acessoExpirado');
  AEE.acessos.gerar(e, c.id, 'x', AEE.somarDias(HOJE, 40));
  assert.equal(rotulo(AEE.somarDias(HOJE, 40)), 'aguardando');
});
test('histórico de acessos: quem gerou, quando, e o que aconteceu com cada link', () => {
  const e = novo(), c = centro(e);
  const a = AEE.acessos.gerar(e, c.id, 'Coordenador ABC', HOJE);
  AEE.acessos.gerar(e, c.id, 'Administrador', AEE.somarDias(HOJE, 1));
  const h = AEE.acessos.historico(e, c.id, AEE.somarDias(HOJE, 1));
  assert.deepEqual(h.map(x => [x.geradoPor, x.situacao]), [['Administrador', 'Aguardando abertura'], ['Coordenador ABC', 'Substituído']]);
  assert.ok(a.token);
});
test('relógio da demonstração só mexe nos links e volta ao reiniciar', () => {
  const arm = memoria();
  const e = novo(arm);
  assert.equal(AEE.acessos.hoje(e), HOJE);
  AEE.acessos.avancar(e, 8);
  assert.equal(AEE.acessos.hoje(e), AEE.somarDias(HOJE, 8));
  assert.equal(novo(arm).dias, 8);
  e.reiniciar();
  assert.equal(AEE.acessos.hoje(e), HOJE);
});
test('links e relógio sobrevivem a recarregar; dados quebrados começam do zero', () => {
  const arm = memoria();
  const e = novo(arm), c = centro(e);
  const { token } = AEE.acessos.gerar(e, c.id, 'x', HOJE);
  assert.equal(AEE.acessos.consultar(novo(arm), token, HOJE).situacao, 'valido');
  const base = { versao: 4, entregas: [], centros: [], alteracoes: [], rascunhos: {} };
  for (const caso of [{ acessos: 5 }, { acessos: [null] }, { acessos: [{ centroId: 1 }] }, { dias: 'x' }, { dias: -3 }]) {
    const r = AEE.criarEstado(memoria({ 'aee-prototipo-v1': JSON.stringify({ ...base, ...caso }) }));
    assert.deepEqual(r.acessos, [], JSON.stringify(caso));
    assert.equal(r.dias, 0);
  }
});
