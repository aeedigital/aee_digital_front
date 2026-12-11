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
