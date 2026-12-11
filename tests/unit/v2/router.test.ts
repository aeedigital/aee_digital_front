// @ts-nocheck
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { AEE } from '@/lib/v2';
const base = AEE.gerarBase(1);
const [r1, r2] = base.regionais.map(r => r.id);
const c1 = base.centros.find(c => c.regionalId === r1).id;
const c2 = base.centros.find(c => c.regionalId === r2).id;
const admin = { perfil: 'admin' };
const coord = { perfil: 'coordenador', regionalId: r1 };
const centro = { perfil: 'centro', centroId: c1 };
const rota = (h, s = admin) => AEE.resolverRota(h, s, base);

test('sem sessão: painel vai para a entrada, revisão abre direto', () => {
  assert.deepEqual(rota('#/painel', null), { redirecionar: '#/entrar' });
  assert.equal(rota('#/revisao/' + c1, null).tela, 'revisao');
  assert.equal(rota('#/revisao/' + c1 + '/9', null).params.passo, '9');
  assert.equal(rota('', null).redirecionar, '#/entrar');
});
test('revisão exige acesso por link, exceto no centro de demonstração', () => {
  assert.equal(AEE.CENTRO_DEMO, c1);
  assert.equal(rota('#/revisao/' + c1, null).tela, 'revisao');
  assert.deepEqual(rota('#/revisao/' + c2, null), { redirecionar: '#/acesso' });
  assert.deepEqual(rota('#/revisao/' + c2 + '/3', null), { redirecionar: '#/acesso' });
  assert.equal(rota('#/revisao/' + c2).tela, 'revisao');
  assert.equal(rota('#/revisao/' + c2, { perfil: 'centro', centroId: c2 }).tela, 'revisao');
  assert.deepEqual(rota('#/revisao/' + c2, { perfil: 'centro', centroId: c1 }), { redirecionar: '#/revisao/' + c1 });
});
test('páginas de acesso são públicas', () => {
  assert.equal(rota('#/acesso', null).tela, 'semAcesso');
  assert.deepEqual(rota('#/acesso/AbC-_123', null), { tela: 'acesso', params: { token: 'AbC-_123' } });
  assert.equal(rota('#/acesso/a/b', null).tela, 'naoEncontrado');
});
test('administrador acessa todas as rotas', () => {
  const todas = { '#/entrar': 'entrada', '#/painel': 'painel', '#/composicao': 'composicao', '#/regionais': 'regionais',
    [`#/regionais/${r1}`]: 'regional', [`#/regionais/${r1}/logins`]: 'logins', '#/centros': 'centros', [`#/centros/${c1}`]: 'ficha',
    [`#/centros/${c1}/topico/mocidade`]: 'topico', [`#/centros/${c1}/historico`]: 'historico', 
    '#/consulta': 'consulta', [`#/consulta/${r1}`]: 'consultaRegional', [`#/consulta/${r1}/${c1}`]: 'consultaCentro' };
  for (const [h, tela] of Object.entries(todas)) assert.equal(rota(h).tela, tela, h);
});
test('perfil do centro só vê a própria revisão', () => {
  for (const h of ['#/painel', '#/centros', '#/revisao/' + c2, '#/consulta'])
    assert.deepEqual(rota(h, centro), { redirecionar: '#/revisao/' + c1 }, h);
  assert.equal(rota('#/revisao/' + c1 + '/conferencia', centro).tela, 'revisao');
});
test('coordenador fica na própria regional e não edita', () => {
  const casa = { redirecionar: '#/regionais/' + r1 };
  for (const h of ['#/centros', '#/regionais', '#/regionais/' + r2, `#/regionais/${r2}/logins`, '#/centros/' + c2])
    assert.deepEqual(rota(h, coord), casa, h);
  assert.deepEqual(rota(`#/centros/${c1}/topico/localizacao`, coord), { redirecionar: '#/centros/' + c1 });
  for (const h of ['#/regionais/' + r1, `#/regionais/${r1}/logins`, '#/centros/' + c1, `#/centros/${c1}/historico`, '#/consulta/' + r2])
    assert.ok(rota(h, coord).tela, h);
});
test('endereços inexistentes dão "não encontrado"', () => {
  for (const h of ['#/centros/zzz', '#/regionais/zzz', `#/centros/${c1}/topico/zzz`, '#/nada', '#/pessoas', '#/revisao/zzz', '#/revisao',
    `#/consulta/${r1}/${c2}`, `#/centros/${c1}/outra`, '#/painel/extra', '#/%E0%A4%A'])
    assert.equal(rota(h).tela, 'naoEncontrado', h);
});
test('coordenador vê o painel da própria regional', () => {
  assert.equal(rota('#/painel', coord).tela, 'painel');
  assert.deepEqual(rota('#/composicao', coord), { redirecionar: '#/regionais/' + r1 });
});
