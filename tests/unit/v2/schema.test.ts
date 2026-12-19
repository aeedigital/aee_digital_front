// @ts-nocheck
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { AEE } from '@/lib/v2';
const ids = g => AEE.grupo(g).topicos;
const campos = id => AEE.topico(id).campos.map(c => c.id);

test('cinco etapas de preenchimento, na ordem pedida', () => {
  assert.deepEqual(AEE.GRUPOS.map(g => g.id), ['casa', 'assistencia', 'juventude', 'demais', 'avaliacao']);
  assert.deepEqual(AEE.GRUPOS.map(g => g.titulo), ['Dados da casa', 'Assistência Espiritual', 'Infância, Juventude e Grupo de Pais', 'Outros trabalhos', 'Avaliação']);
  assert.deepEqual(ids('casa'), ['centro', 'localizacao', 'responsavel', 'diretoria']);
  assert.deepEqual(ids('assistencia'), ['assistencia']);
  assert.deepEqual(ids('juventude'), ['evangelizacao', 'preMocidade', 'mocidade', 'grupoPais']);
  assert.deepEqual(ids('demais'), ['cursoBasico', 'eae', 'mediuns', 'eaeDistancia', 'falandoCoracao', 'andreLuiz', 'pauloTarso', 'outros']);
  assert.deepEqual(ids('avaliacao'), ['autoavaliacao', 'avaliacao']);
  assert.deepEqual(AEE.GRUPOS.flatMap(g => g.topicos), AEE.TOPICOS.map(t => t.id));
});
test('dados da casa: telefone e WhatsApp separados, autorização junto e sem mandato', () => {
  assert.ok(campos('centro').includes('telefone') && campos('centro').includes('whatsapp'));
  assert.ok(campos('centro').includes('autorizaSite'));
  assert.match(AEE.topico('centro').ajuda, /apenas os dados do centro/i);
  assert.deepEqual(campos('responsavel'), ['nome', 'telefone', 'email']);
  assert.deepEqual(campos('diretoria'), ['nome', 'telefone', 'email']);
});
test('trabalhos: vários horários na assistência; um em evangelização e pré-mocidade; o resto é sim ou não', () => {
  assert.deepEqual(AEE.topico('assistencia').campos.map(c => [c.id, c.tipo]), [['agendas', 'agendas']]);
  for (const id of ['evangelizacao', 'preMocidade']) assert.deepEqual(campos(id), ['agenda'], id);
  for (const id of ['mocidade', 'grupoPais', 'cursoBasico', 'eae', 'mediuns', 'eaeDistancia', 'falandoCoracao', 'andreLuiz', 'pauloTarso'])
    assert.deepEqual(campos(id), [], id);
  assert.equal(AEE.topico('eaeDistanciaGrupo'), undefined);
  assert.deepEqual(campos('outros'), ['cestas', 'gestante']);
});
test('o que não foi pedido saiu do cadastro', () => {
  for (const id of ['geral', 'fdj', 'regionais', 'comentarios']) assert.equal(AEE.topico(id), undefined, id);
  assert.ok(!JSON.stringify(AEE.TOPICOS).match(/total de voluntários|totalVoluntarios|mandato|assistidos|Total de alunos/i));
});
test('trabalho oferecido exige horário completo; não oferecido não exige', () => {
  const t = AEE.topico('evangelizacao');
  assert.ok(AEE.validarTopico(t, { oferece: true, valores: {} }).agenda);
  assert.ok(AEE.validarTopico(t, { oferece: true, valores: { agenda: { dia: 'Segunda-feira', hora: '' } } }).agenda);
  assert.deepEqual(AEE.validarTopico(t, { oferece: false, valores: {} }), {});
  assert.deepEqual(AEE.validarTopico(AEE.topico('mocidade'), { oferece: true, valores: {} }), {});
});
test('assistência aceita vários horários, inclusive dois no mesmo dia', () => {
  const t = AEE.topico('assistencia');
  const v = agendas => AEE.validarTopico(t, { oferece: true, valores: { agendas } });
  const h = (dia, hora) => ({ dia, hora });
  const oito = [h('Segunda-feira', '09:00'), h('Segunda-feira', '15:00'), h('Terça-feira', '20:00'), h('Quarta-feira', '09:00'),
    h('Quinta-feira', '15:00'), h('Sexta-feira', '20:00'), h('Sábado', '09:00'), h('Domingo', '09:00')];
  assert.deepEqual(v(oito), {});
  assert.ok(v([]).agendas);
  assert.ok(v([h('', '')]).agendas);
  assert.match(v([h('Segunda-feira', '09:00'), h('Terça-feira', '')]).agendas, /dia e o horário/i);
  assert.match(v([h('Segunda-feira', '09:00'), h('Segunda-feira', '09:00')]).agendas, /repetido/i);
});
test('dados da casa perguntam sobre acessibilidade', () => {
  const c = AEE.topico('centro').campos.find(x => x.id === 'acessibilidade');
  assert.ok(c.obrigatorio);
  assert.equal(c.rotulo, 'Nível de acessibilidade do espaço');
  assert.equal(c.tipo, 'nivel');
  assert.deepEqual(c.opcoes, ['Total', 'Parcial', 'Limitado', 'Não acessível']);
  assert.deepEqual(c.opcoes.map(o => c.descricoes[o]), [
    'acesso sem escadas/rampa e banheiro adaptado',
    'atividades ou atendimento no térreo, mas sem banheiro adaptado',
    'possui escadas, conta apenas com apoio de voluntários',
    'apenas escadas e sem recursos de apoio']);
});
test('formatos: e-mail, telefone, WhatsApp e CEP; livres no exterior', () => {
  const r = AEE.topico('responsavel');
  const e = AEE.validarTopico(r, { valores: { nome: 'A', telefone: '12', email: 'a@b' } });
  assert.ok(e.email && e.telefone);
  assert.equal(AEE.validarTopico(r, { valores: { nome: 'A', telefone: '12', email: 'a@b.org' } }, { exterior: true }).telefone, undefined);
  const c = { regional: 'r01', nome: 'n', apelido: 'a', autorizaSite: false, acessibilidade: 'Parcial', whatsapp: '123' };
  assert.ok(AEE.validarTopico(AEE.topico('centro'), { valores: { ...c, whatsapp: '', acessibilidade: 'Sim' } }).acessibilidade);
  assert.deepEqual(Object.keys(AEE.validarTopico(AEE.topico('centro'), { valores: c })), ['whatsapp']);
  assert.ok(AEE.validarTopico(AEE.topico('centro'), { valores: { ...c, whatsapp: '', autorizaSite: null } }).autorizaSite);
  assert.ok(AEE.validarTopico(AEE.topico('centro'), { valores: { ...c, whatsapp: '', fundacao: '2020-02-31' } }).fundacao);
  const v = { bairro: 'B', cidade: 'C', uf: 'SP', cep: '123', pais: 'Brasil' };
  assert.ok(AEE.validarTopico(AEE.topico('localizacao'), { valores: v }).cep);
  assert.equal(AEE.validarTopico(AEE.topico('localizacao'), { valores: v }, { exterior: true }).cep, undefined);
});

test('site aceita só endereço de site; redes aceitam endereço ou @usuario', () => {
  const t = AEE.topico('centro');
  const base = { regional: 'r01', nome: 'n', apelido: 'a', autorizaSite: true, acessibilidade: 'Total' };
  const erro = (campo, v) => AEE.validarTopico(t, { valores: { ...base, [campo]: v } })[campo];
  for (const ok of ['exemplo.org', 'www.exemplo.org.br', 'https://exemplo.org/pagina?x=1', 'http://exemplo.org', ' https://exemplo.org ', ''])
    assert.equal(erro('site', ok), undefined, ok);
  for (const ruim of ['abc', 'exemplo', 'a.b', 'ftp://exemplo.org', 'javascript:alert(1)', 'exemplo org', 'https://', 'http://exemplo', '@usuario'])
    assert.match(erro('site', ruim), /site/i, ruim);
  for (const ok of ['@casa_exemplo', 'facebook.com/casaexemplo', 'https://instagram.com/casa.exemplo'])
    for (const campo of ['facebook', 'instagram']) assert.equal(erro(campo, ok), undefined, campo + ' ' + ok);
  for (const ruim of ['casa', '@', '@a', 'javascript:alert(1)', 'casa exemplo'])
    assert.ok(erro('facebook', ruim), ruim);
});
test('normalizarUrl completa com https e deixa @usuario como está', () => {
  assert.equal(AEE.normalizarUrl('  exemplo.org '), 'https://exemplo.org');
  assert.equal(AEE.normalizarUrl('http://exemplo.org'), 'http://exemplo.org');
  assert.equal(AEE.normalizarUrl('@casa_exemplo'), '@casa_exemplo');
  assert.equal(AEE.normalizarUrl(''), '');
  assert.equal(AEE.normalizarUrl('abc'), 'https://abc');
});
test('descrição do Grupo Integrado segue o Estatuto', () => {
  assert.equal(AEE.topico('autoavaliacao').ajuda,
    'Pelo Estatuto da AEE, um Grupo Integrado deve cumprir o programa da Escola de Aprendizes do Evangelho por, no mínimo, 12 meses e participar ativamente das reuniões, encontros e atividades da Aliança e da Regional.');
});
