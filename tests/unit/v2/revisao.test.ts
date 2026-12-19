// @ts-nocheck
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { AEE } from '@/lib/v2';
const HOJE = AEE.HOJE;

function memoria(inicial = {}) {
  const m = new Map(Object.entries(inicial));
  return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) };
}
const novo = (arm = memoria()) => AEE.criarEstado(arm);
const alvo = e => e.base.centros[0].id;
const rascunhoDe = (e, c) => AEE.revisao.abrir(e, c, HOJE).rascunho;
const respostasDo = (r, g) => Object.fromEntries(AEE.grupo(g).topicos.map(id => [id, AEE.copia(r.respostas[id])]));
const confirmarAte = (e, c, n) => {
  for (const g of AEE.GRUPOS.slice(0, n)) {
    const res = AEE.revisao.confirmar(e, c, g.id, respostasDo(rascunhoDe(e, c), g.id), HOJE);
    assert.ok(res.ok, g.id + JSON.stringify(res.erros));
  }
};
const entregas2026 = (e, c) => e.base.entregas.filter(x => x.centroId === c && x.ano === 2026);

test('abre com as respostas do ano anterior e a avaliação do cadastro em branco', () => {
  const e = novo(), c = alvo(e);
  const a = AEE.revisao.abrir(e, c, HOJE);
  assert.equal(a.situacao, 'aberta');
  const ant = e.base.entregas.find(x => x.centroId === c && x.ano === 2025).respostas;
  assert.deepEqual(a.rascunho.respostas, { ...ant, avaliacao: { valores: {} } });
});
test('etapa bloqueada volta à primeira não confirmada', () => {
  const e = novo(), c = alvo(e);
  assert.equal(AEE.revisao.passoPermitido(rascunhoDe(e, c), 3), 1);
  confirmarAte(e, c, 1);
  const r = rascunhoDe(e, c);
  assert.equal(AEE.revisao.passoPermitido(r, '2'), 2);
  assert.equal(AEE.revisao.passoPermitido(r, 1), 1);
  assert.equal(AEE.revisao.passoPermitido(r, 3), 2);
  for (const p of [0, 6, 'abc', undefined, '1.5', 'conferencia']) assert.equal(AEE.revisao.passoPermitido(r, p), 2);
  confirmarAte(e, c, 5);
  assert.equal(AEE.revisao.passoPermitido(rascunhoDe(e, c), 'conferencia'), 'conferencia');
});
test('erro em qualquer parte da etapa impede a confirmação inteira', () => {
  const e = novo(), c = alvo(e);
  const respostas = respostasDo(rascunhoDe(e, c), 'casa');
  respostas.responsavel.valores.nome = '';
  respostas.centro.valores.apelido = 'Outro apelido';
  const r = AEE.revisao.confirmar(e, c, 'casa', respostas, HOJE);
  assert.equal(r.ok, false); assert.ok(r.erros.responsavel.nome);
  assert.deepEqual(rascunhoDe(e, c).confirmados, []);
  assert.notEqual(rascunhoDe(e, c).respostas.centro.valores.apelido, 'Outro apelido');
  const fora = AEE.revisao.confirmar(e, c, 'juventude', respostasDo(rascunhoDe(e, c), 'juventude'), HOJE);
  assert.equal(fora.ok, false);
});
test('finalizar exige todas as etapas e cria uma única entrega', () => {
  const e = novo(), c = alvo(e);
  confirmarAte(e, c, 4);
  const f = AEE.revisao.finalizar(e, c, HOJE);
  assert.equal(f.ok, false); assert.deepEqual(f.faltando, ['avaliacao']);
  confirmarAte(e, c, 5);
  assert.equal(AEE.revisao.finalizar(e, c, HOJE).ok, true);
  AEE.revisao.finalizar(e, c, HOJE);
  assert.equal(entregas2026(e, c).length, 1);
  assert.equal(entregas2026(e, c)[0].origem, 'revisao');
});
test('finalizada, encerrada e inexistente não gravam', () => {
  const e = novo(), c = alvo(e);
  confirmarAte(e, c, 5); AEE.revisao.finalizar(e, c, HOJE);
  assert.equal(AEE.revisao.abrir(e, c, HOJE).situacao, 'finalizada');
  assert.equal(AEE.revisao.confirmar(e, c, 'demais', respostasDo(rascunhoDe(e, c), 'demais'), HOJE).ok, false);
  const outro = novo(), d = alvo(outro);
  assert.equal(AEE.revisao.abrir(outro, d, '2026-05-01').situacao, 'encerrada');
  assert.equal(AEE.revisao.confirmar(outro, d, 'casa', {}, '2026-05-01').ok, false);
  assert.equal(AEE.revisao.finalizar(outro, d, '2026-05-01').ok, false);
  AEE.revisao.guardarDigitacao(outro, d, 'casa', {}, '2026-05-01');
  assert.deepEqual(outro.rascunhos, {});
  assert.equal(AEE.revisao.abrir(outro, 'zzz', HOJE).situacao, 'inexistente');
});
test('centro que já entregou na base abre como finalizado', () => {
  const e = novo();
  const c = e.base.entregas.find(x => x.ano === 2026).centroId;
  assert.equal(AEE.revisao.abrir(e, c, HOJE).situacao, 'finalizada');
});
test('progresso e entrega sobrevivem a recarregar', () => {
  const arm = memoria();
  const e = novo(arm), c = alvo(e);
  confirmarAte(e, c, 2);
  assert.equal(rascunhoDe(novo(arm), c).confirmados.length, 2);
  confirmarAte(e, c, 5); AEE.revisao.finalizar(e, c, HOJE);
  assert.equal(entregas2026(novo(arm), c).length, 1);
});
test('grava só diferenças e reiniciar volta ao começo', () => {
  const arm = memoria();
  const e = novo(arm), c = alvo(e);
  confirmarAte(e, c, 1);
  assert.ok(arm.getItem('aee-prototipo-v1').length < 20000);
  e.reiniciar();
  assert.deepEqual(e.rascunhos, {});
  assert.deepEqual(novo(arm).rascunhos, {});
});
test('armazenamento corrompido, antigo, bloqueado ou ausente começa do zero', () => {
  const quebra = { getItem() { throw new Error('bloqueado'); }, setItem() { throw new Error('cheio'); }, removeItem() { throw new Error('x'); } };
  for (const arm of [memoria({ 'aee-prototipo-v1': '{lixo' }), memoria({ 'aee-prototipo-v1': '{"versao":3}' }),
    memoria({ 'aee-prototipo-v1': 'null' }), memoria({ 'aee-prototipo-v1': '{"versao":4,"entregas":5}' }), quebra, null]) {
    const e = AEE.criarEstado(arm);
    assert.deepEqual(e.rascunhos, {});
    assert.equal(e.base.centros.length, 366);
    e.salvar(); e.reiniciar();
  }
});
test('edição do administrador não conta como revisão', () => {
  const arm = memoria();
  const e = novo(arm), c = alvo(e);
  const antes = e.base.entregas.filter(x => x.origem === 'revisao').length;
  assert.equal(AEE.editarComoAdmin(e, c, 'assistencia', { oferece: true, valores: {} }, HOJE).ok, false);
  assert.equal(AEE.editarComoAdmin(e, c, 'diretoria', { valores: { nome: 'Presidente Novo', telefone: '(00) 90000-0001', email: 'p@exemplo.org' } }, HOJE).ok, true);
  assert.equal(e.base.entregas.filter(x => x.origem === 'revisao').length, antes);
  assert.equal(e.base.alteracoes.length, 1);
  const r = novo(arm);
  const ultima = r.base.entregas.filter(x => x.centroId === c).sort((a, b) => b.ano - a.ano)[0];
  assert.equal(ultima.respostas.diretoria.valores.nome, 'Presidente Novo');
  assert.deepEqual(r.rascunhos, {});
});
test('administrador edita centro sem histórico e o nome vale na lista', () => {
  const e = novo();
  const semRegional = e.base.centros.find(x => !x.regionalId).id;
  const dados = { valores: { regional: 'r02', nome: 'Centro Novo', apelido: 'Novo', autorizaSite: true, acessibilidade: 'Total' } };
  assert.equal(AEE.editarComoAdmin(e, semRegional, 'centro', dados, HOJE).ok, true);
  const criada = e.base.entregas.filter(x => x.centroId === semRegional);
  assert.equal(criada.length, 1); assert.equal(criada[0].origem, 'admin');
  const centro = e.base.centros.find(x => x.id === semRegional);
  assert.equal(centro.nome, 'Centro Novo'); assert.equal(centro.regionalId, 'r02');
  assert.equal(AEE.revisao.abrir(e, semRegional, HOJE).situacao, 'aberta');
});

test('edição do administrador não reescreve o ano anterior', () => {
  const e = novo(), c = alvo(e);
  const doAno = ano => e.base.entregas.find(x => x.centroId === c && x.ano === ano);
  const original = JSON.stringify(doAno(2025));
  assert.ok(AEE.editarComoAdmin(e, c, 'mocidade', { oferece: true, valores: {} }, HOJE).ok);
  assert.equal(JSON.stringify(doAno(2025)), original);
  assert.equal(doAno(2026).origem, 'admin');
  assert.equal(doAno(2026).respostas.mocidade.oferece, true);
  assert.equal(AEE.revisao.abrir(e, c, HOJE).situacao, 'aberta');
});
test('correção do administrador vale na entrega, mesmo em etapa confirmada ou em digitação', () => {
  const e = novo(), c = alvo(e);
  confirmarAte(e, c, 1);
  AEE.revisao.guardarDigitacao(e, c, 'demais', respostasDo(rascunhoDe(e, c), 'demais'), HOJE);
  const nova = { valores: { nome: 'Corrigido Admin', telefone: '(00) 90000-0002', email: 'c@exemplo.org' } };
  assert.ok(AEE.editarComoAdmin(e, c, 'responsavel', nova, HOJE).ok);
  assert.ok(AEE.editarComoAdmin(e, c, 'eae', { oferece: false, valores: {} }, HOJE).ok);
  assert.equal(rascunhoDe(e, c).digitando.demais.eae.oferece, false);
  confirmarAte(e, c, 5);
  assert.ok(AEE.revisao.finalizar(e, c, HOJE).ok);
  const finais = entregas2026(e, c);
  assert.equal(finais.length, 1);
  assert.equal(finais[0].respostas.responsavel.valores.nome, 'Corrigido Admin');
});
test('dados salvos válidos como JSON mas quebrados por dentro não derrubam o sistema', () => {
  const base = { versao: 4, entregas: [], centros: [], alteracoes: [], rascunhos: {} };
  const casos = [{ entregas: [null] }, { centros: [null] }, { entregas: [{ centroId: 'c001' }] },
    { alteracoes: [null] }, { periodoTela: { de: 5, ate: 6 } }, { rascunhos: { c001: { ano: 2026 } } }, { rascunhos: { c001: null } }];
  for (const caso of casos) {
    const e = AEE.criarEstado(memoria({ 'aee-prototipo-v1': JSON.stringify({ ...base, ...caso }) }));
    assert.deepEqual(e.rascunhos, {}, JSON.stringify(caso));
    assert.equal(e.base.entregas.length, AEE.gerarBase(1).entregas.length, JSON.stringify(caso));
    assert.equal(typeof e.periodoTela.de, 'string');
    assert.ok(e.base.alteracoes.every(Boolean));
  }
});
test('outra aba: recarregar traz o que foi salvo e não o apaga depois', () => {
  const arm = memoria();
  const abaAdmin = novo(arm), abaCentro = novo(arm), c = alvo(abaAdmin);
  confirmarAte(abaCentro, c, 23);
  AEE.revisao.finalizar(abaCentro, c, HOJE);
  abaAdmin.recarregar();
  abaAdmin.periodoTela = { de: '2025-01-19', ate: '2025-04-13' };
  abaAdmin.salvar();
  assert.equal(entregas2026(novo(arm), c).length, 1);
});
test('consulta pública respeita quem não autorizou a divulgação', () => {
  const base = AEE.gerarBase(1);
  const sim = AEE.copia(base.entregas[0].respostas);
  sim.centro.valores.autorizaSite = true;
  const publicos = AEE.topicosPublicos(sim).map(t => t.id);
  assert.ok(publicos.includes('localizacao') && publicos.includes('centro'));
  for (const oculto of ['responsavel', 'diretoria', 'avaliacao']) assert.ok(!publicos.includes(oculto));
  sim.centro.valores.autorizaSite = false;
  assert.deepEqual(AEE.topicosPublicos(sim), []);
});
const entregar = (e, c) => { confirmarAte(e, c, AEE.GRUPOS.length); assert.ok(AEE.revisao.finalizar(e, c, HOJE).ok); };
test('centro atualiza os dados depois de entregar, sem mudar a data da entrega', () => {
  const e = novo(), c = alvo(e);
  entregar(e, c);
  assert.equal(AEE.revisao.atualizar(e, c, HOJE).ok, true);
  const a = AEE.revisao.abrir(e, c, '2026-03-20');
  assert.equal(a.situacao, 'aberta');
  assert.equal(a.rascunho.atualizacao, true);
  assert.equal(AEE.revisao.passoPermitido(a.rascunho, 3), 3, 'todas as etapas ficam livres');
  const respostas = respostasDo(a.rascunho, 'casa');
  respostas.centro.valores.telefone = '(11) 3333-4444';
  assert.ok(AEE.revisao.confirmar(e, c, 'casa', respostas, '2026-03-20').ok);
  assert.ok(AEE.revisao.finalizar(e, c, '2026-03-20').ok);
  const [entrega] = entregas2026(e, c);
  assert.equal(entregas2026(e, c).length, 1);
  assert.equal(entrega.entregueEm, HOJE, 'a primeira entrega vale para a adesão');
  assert.equal(entrega.atualizadaEm, '2026-03-20');
  assert.equal(entrega.respostas.centro.valores.telefone, '(11) 3333-4444');
  const alt = e.base.alteracoes.filter((x) => x.centroId === c);
  assert.deepEqual(alt.map((x) => [x.topicoId, x.origem, x.em]), [['centro', 'centro', '2026-03-20']]);
  assert.equal(AEE.revisao.abrir(e, c, '2026-03-20').situacao, 'finalizada');
});
test('atualização descartada não muda a entrega', () => {
  const e = novo(), c = alvo(e);
  entregar(e, c);
  AEE.revisao.atualizar(e, c, HOJE);
  const r = respostasDo(rascunhoDe(e, c), 'casa');
  r.centro.valores.telefone = '(11) 3333-4444';
  AEE.revisao.confirmar(e, c, 'casa', r, HOJE);
  AEE.revisao.descartarAtualizacao(e, c);
  const a = AEE.revisao.abrir(e, c, HOJE);
  assert.equal(a.situacao, 'finalizada');
  assert.notEqual(a.rascunho.respostas.centro.valores.telefone, '(11) 3333-4444');
  assert.equal(AEE.revisao.atualizar(novo(), c, HOJE).ok, false, 'só quem já entregou atualiza');
});
