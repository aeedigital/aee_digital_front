// @ts-nocheck
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { renderToStaticMarkup } from 'react-dom/server';
import { alternador, botao, el, paginacao, selo, tabela } from '@/lib/v2/ui/h.js';

const html = (no) => renderToStaticMarkup(no);

test('el converte atributos do HTML para o React e não interpreta texto como HTML', () => {
  assert.equal(html(el('label', { class: 'a', for: 'x' }, '<b>oi</b>')), '<label class="a" for="x">&lt;b&gt;oi&lt;/b&gt;</label>');
  assert.equal(html(el('div', { style: 'grid-template-columns:repeat(2,1fr);--x:3' })), '<div style="grid-template-columns:repeat(2,1fr);--x:3"></div>');
  assert.equal(html(el('svg', { viewBox: '0 0 1 1' }, el('path', { 'stroke-width': 2, d: 'M0 0' }))), '<svg viewBox="0 0 1 1"><path stroke-width="2" d="M0 0"></path></svg>');
});

test('el: option mantém o value; select e input aceitam valor inicial', () => {
  assert.equal(html(el('select', { value: 'b' }, el('option', { value: 'a' }, 'A'), el('option', { value: 'b' }, 'B'))),
    '<select><option value="a">A</option><option value="b" selected="">B</option></select>');
  assert.equal(html(el('input', { type: 'text', value: 'oi' })), '<input type="text" value="oi"/>');
});

test('el ignora filhos vazios e achata listas', () => {
  assert.equal(html(el('p', {}, null, false, ['a', ['b']], undefined, 3)), '<p>ab3</p>');
});

test('botão, selo e alternador mantêm as classes do visual', () => {
  assert.equal(html(botao('Salvar', () => {}, 'cta')), '<button type="button" class="btn btn-cta">Salvar</button>');
  assert.match(html(selo('Integrada')), /class="selo selo-bom"/);
  assert.match(html(alternador('Ano', [[2025, '2025'], [2026, '2026']], 2026, () => {})), /aria-pressed="true">2026/);
});

test('tabela usa o rótulo da coluna em cada célula e mostra "Nada para mostrar" sem linhas', () => {
  const t = html(tabela(['Nome', { rotulo: 'Total', conteudo: 'Total' }], [['Ana', 1200]], 'Pessoas'));
  assert.match(t, /data-rotulo="Nome"/);
  assert.match(t, /<td class="num" data-rotulo="Total">/);
  assert.match(t, /1\.200/);
  assert.match(html(tabela(['A'], [], 'x')), /Nada para mostrar/);
});

test('paginação desativa Anterior na primeira página e Próxima na última', () => {
  const p = (pagina) => html(paginacao({ pagina, paginas: 3, de: 1, ate: 25 }, 60, () => {}));
  assert.match(p(1), /disabled=""[^>]*>Anterior/);
  assert.doesNotMatch(p(1), /disabled=""[^>]*>Próxima/);
  assert.match(p(3), /disabled=""[^>]*>Próxima/);
});

import { EsqueletoDaTela, FaixaHistorico, partesDaTela } from '@/lib/v2/ui/historico.jsx';

const baseDe = () => ({ centros: [{ id: 'c1', regionalId: 'r1' }, { id: 'c2', regionalId: null }], regionais: [{ id: 'r1', nome: 'ABC' }] });
const estadoDe = (feitas, falhas = []) => ({ base: baseDe(), historico: { partes: ['r1', 'r2', 'r3'], feitas: new Set(feitas), falhas: new Set(falhas) } });

test('histórico: quais telas esperam e por quais partes', () => {
  const b = baseDe();
  assert.deepEqual(partesDaTela({ tela: 'painel', params: {} }, b), []);
  assert.deepEqual(partesDaTela({ tela: 'regional', params: { r: 'r1' } }, b), ['r1']);
  assert.deepEqual(partesDaTela({ tela: 'ficha', params: { c: 'c1' } }, b), ['r1']);
  assert.deepEqual(partesDaTela({ tela: 'ficha', params: { c: 'c2' } }, b), ['sem-regional']);
  assert.equal(partesDaTela({ tela: 'revisao', params: { c: 'c1' } }, b), null);
  assert.equal(partesDaTela({ tela: 'entrada', params: {} }, b), null);
});

test('faixa de histórico mostra o andamento, avisa a falha e some quando tudo chegou', () => {
  const andamento = html(el(FaixaHistorico, { estado: estadoDe(['r1']), tentarDeNovo: () => {} }));
  assert.match(andamento, /Carregando o histórico das regionais/);
  assert.match(andamento, /1 de 3/);
  const erro = html(el(FaixaHistorico, { estado: estadoDe(['r1'], ['r1x', 'r2']), tentarDeNovo: () => {} }));
  assert.match(erro, /faixa-historico erro/);
  assert.match(erro, /r2 não carregou/);
  assert.match(erro, /Tentar de novo/);
  assert.equal(html(el(FaixaHistorico, { estado: estadoDe(['r1', 'r2', 'r3']), tentarDeNovo: () => {} })), '');
  assert.equal(html(el(FaixaHistorico, { estado: { base: baseDe(), historico: { partes: [], feitas: new Set(), falhas: new Set() } }, tentarDeNovo: () => {} })), '');
});

test('esqueleto aparece como região ocupada e escondida dos leitores de tela', () => {
  const h = html(el(EsqueletoDaTela));
  assert.match(h, /aria-busy="true"/);
  assert.match(h, /class="esqueleto e-titulo" aria-hidden="true"/);
});
