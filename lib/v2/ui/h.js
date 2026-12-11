// Ajuda a escrever a interface como no protótipo: el(tag, atributos, ...filhos) devolve um elemento React.
// Os nomes dos atributos seguem o HTML (class, for, tabindex...) e são convertidos para os do React.
import { createElement, Fragment, isValidElement } from 'react';

export const Fragmento = Fragment;
import { AEE } from '../aee.js';

const NOMES = {
  class: 'className', for: 'htmlFor', tabindex: 'tabIndex', colspan: 'colSpan', maxlength: 'maxLength', inputmode: 'inputMode',
  autocomplete: 'autoComplete', autocapitalize: 'autoCapitalize', spellcheck: 'spellCheck', novalidate: 'noValidate',
  onKeydown: 'onKeyDown', onInput: 'onChange',
};
const camel = (s) => s.replace(/-(\w)/g, (_, c) => c.toUpperCase());
const estilo = (s) => {
  if (typeof s !== 'string') return s;
  const o = {};
  for (const par of s.split(';')) {
    const i = par.indexOf(':');
    if (i < 0) continue;
    const k = par.slice(0, i).trim();
    o[k.startsWith('--') ? k : camel(k)] = par.slice(i + 1).trim();
  }
  return o;
};

export function el(tag, attrs, ...filhos) {
  // componentes (não tags HTML) recebem as propriedades como estão
  if (typeof tag !== 'string' && tag !== Fragment) return createElement(tag, attrs || {}, ...filhos.flat(Infinity).filter((f) => f !== undefined && f !== null && f !== false));
  const p = {};
  const controlado = !!attrs && (attrs.onChange || attrs.onInput);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (k === 'checked' && controlado) { p.checked = !!v; continue; }
    if (v === undefined || v === null || v === false) continue;
    const nome = NOMES[k] || k;
    if (k === 'onInput' && attrs.onChange) continue;
    if (k === 'style') p.style = estilo(v);
    else if (k === 'value' && !controlado && (tag === 'input' || tag === 'select' || tag === 'textarea')) p.defaultValue = v;
    else if (k === 'checked') p.defaultChecked = true;
    else if (nome.includes('-') && !/^(aria|data)-/.test(nome)) p[camel(nome)] = v;
    else p[nome] = v;
  }
  const lista = filhos.flat(Infinity).filter((f) => f !== undefined && f !== null && f !== false);
  return createElement(tag, p, ...lista);
}

const TRACOS = {
  relatorio: 'M5 2h7l4 4v12H5zM12 2v4h4M8 10h5M8 13h5M8 16h3',
  painel: 'M3 3h6v6H3zM11 3h6v6h-6zM3 11h6v6H3zM11 11h6v6h-6z',
  regionais: 'M10 18s6-5.2 6-10a6 6 0 1 0-12 0c0 4.8 6 10 6 10zM10 10.2a2.2 2.2 0 1 0 0-4.4 2.2 2.2 0 0 0 0 4.4z',
  centros: 'M3 17V8l7-5 7 5v9zM8 17v-5h4v5',
  consulta: 'M9 15a6 6 0 1 0 0-12 6 6 0 0 0 0 12zM13.5 13.5 17 17',
  composicao: 'M10 3v7h7a7 7 0 1 1-7-7zM13 3.6A7 7 0 0 1 16.4 7H13z',
  expandir: 'M12 3h5v5M17 3l-6 6M8 17H3v-5M3 17l6-6',
  baixar: 'M10 3v10M6 9.5l4 4 4-4M4 17h12',
  calendario: 'M4 4.5h12V17H4zM4 8.5h12M7 3v3M13 3v3',
  trocar: 'M4 7h11l-3-3M16 13H5l3 3',
  reiniciar: 'M4 10a6 6 0 1 1 1.8 4.3M4 15v-4h4',
  subir: 'M6 14 14 6M8 6h6v6',
  descer: 'M6 6l8 8M14 8v6H8',
  seta: 'M8 5l5 5-5 5',
  mais: 'M3.5 10a1 1 0 1 0 2 0 1 1 0 1 0-2 0zM9 10a1 1 0 1 0 2 0 1 1 0 1 0-2 0zM14.500 10a1 1 0 1 0 2 0 1 1 0 1 0-2 0z',
  barras: 'M3 5h14M3 10h14M3 15h14',
  olho: 'M2 10s3-5.5 8-5.5S18 10 18 10s-3 5.500-8 5.500S2 10 2 10zM10 12.3a2.3 2.3 0 1 0 0-4.600 2.300 2.300 0 0 0 0 4.600z',
  ficha: 'M5 2.500h7l4 4v11H5zM12 2.500v4h4M7.500 11h6M7.500 14h6',
  relogio: 'M10 17a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM10 6v4l3 2',
  elo: 'M8.500 11.500a3 3 0 0 0 4.200 0l2.600-2.600a3 3 0 0 0-4.200-4.200L10 5.800M11.500 8.500a3 3 0 0 0-4.200 0l-2.600 2.600a3 3 0 0 0 4.200 4.200L10 14.200',
};
export const icone = (nome, classe = 'icone') => el('svg', { viewBox: '0 0 20 20', class: classe, 'aria-hidden': 'true' }, el('path', { d: TRACOS[nome] || '' }));
export const botaoIcone = (nome, rotulo, aoClicar) =>
  el('button', { type: 'button', class: 'btn-icone', 'aria-label': rotulo, title: rotulo, onClick: aoClicar }, icone(nome));
export const iniciais = (nome) => String(nome || '').split(/\s+/).filter((p) => /^\p{L}/u.test(p) && p !== 'Exemplo').slice(0, 2)
  .map((p) => p[0].toUpperCase()).join('');

export const botao = (texto, aoClicar, tipo = 'sec', extra = {}) =>
  el('button', { type: 'button', class: 'btn btn-' + tipo, onClick: aoClicar, ...extra }, texto);
export const link = (texto, href, classe = 'link') => el('a', { href, class: classe }, texto);

const TONS = {
  Integrada: 'bom', Completo: 'bom', Inscrita: 'info', 'Em progresso': 'alerta', Pendente: 'ruim', Inativa: 'neutro',
  Entregue: 'bom', 'Falta responder': 'ruim', 'Aguarda análise': 'alerta', 'Análise finalizada': 'bom',
};
export const selo = (texto, tom) => el('span', { class: 'selo selo-' + (tom || TONS[texto] || 'neutro') }, texto);

export const cabecalho = (titulo, subtitulo, ...acoes) => el('header', { class: 'cabecalho' },
  el('div', {}, el('h1', {}, titulo), subtitulo && el('p', { class: 'sub' }, subtitulo)),
  el('div', { class: 'acoes' }, acoes));

export const campoRotulado = (rotulo, controle, classe = '') => el('label', { class: 'rotulo ' + classe }, el('span', {}, rotulo), controle);

// coluna: texto, elemento ou {rotulo, conteudo, ordem: 'ascending'|'descending'|null}
export function tabela(colunas, linhas, legenda, { cartoes = false, fixa = false } = {}) {
  const info = colunas.map((c) => (c && typeof c === 'object' && !isValidElement(c) ? c : { rotulo: String(c), conteudo: c }));
  return el('div', {
    class: 'tabela-rolagem' + (cartoes ? ' tabela-cartoes' : '') + (fixa ? ' tabela-fixa' : ''),
    tabindex: '0', role: 'region', 'aria-label': legenda || 'Tabela',
  }, el('table', {},
    el('thead', {}, el('tr', {}, info.map((c, i) => el('th', { key: i, scope: 'col', 'aria-sort': c.ordem || null }, c.conteudo)))),
    el('tbody', {}, linhas.length
      ? linhas.map((l, n) => el('tr', { key: n }, l.map((v, i) => el('td', { key: i, class: typeof v === 'number' ? 'num' : null, 'data-rotulo': info[i].rotulo },
        el('div', { class: 'celula' }, typeof v === 'number' ? v.toLocaleString('pt-BR') : v)))))
      : el('tr', {}, el('td', { colspan: colunas.length, class: 'vazio' }, 'Nada para mostrar')))));
}

// seletor de duas ou mais opções; opcoes: [[valor, texto]]
export const alternador = (rotulo, opcoes, atual, aoMudar, pequeno = false) => el('div', {
  class: 'segmentos' + (pequeno ? ' pequeno' : ''), role: 'group', 'aria-label': rotulo,
}, opcoes.map(([valor, texto]) => el('button', { key: String(valor), type: 'button', 'aria-pressed': String(valor === atual), onClick: () => aoMudar(valor) }, texto)));

export const paginacao = (p, total, aoMudar) => el('nav', { class: 'paginacao', 'aria-label': 'Páginas' },
  el('span', { class: 'sub' }, p.de + '–' + p.ate + ' de ' + total),
  botao('Anterior', () => aoMudar(p.pagina - 1), 'sec btn-pequeno', { disabled: p.pagina <= 1 }),
  el('span', {}, 'Página ' + p.pagina + ' de ' + p.paginas),
  botao('Próxima', () => aoMudar(p.pagina + 1), 'sec btn-pequeno', { disabled: p.pagina >= p.paginas }));

export const pessoa = (nome, ...resto) => el('span', { class: 'com-avatar' },
  el('span', { class: 'avatar', 'aria-hidden': 'true' }, iniciais(nome)), el('span', {}, nome, resto));

AEE.iniciais = iniciais;
