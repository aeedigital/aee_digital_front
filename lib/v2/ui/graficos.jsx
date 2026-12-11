'use client';
// Gráficos do painel, desenhados em SVG (mesmo desenho do protótipo, sem biblioteca de gráficos).
import { useEffect, useRef, useState } from 'react';
import { el } from './h.js';
import { dica, esconderDica, mostrarDica } from './dica.js';

// até três séries: cores distintas; quatro séries: degraus do mesmo azul
const paleta = (n) => (i) => (n > 3 ? 'var(--rampa-' + ((i % 4) + 1) + ')' : 'var(--serie-' + ((i % 3) + 1) + ')');
const num = (v) => v.toLocaleString('pt-BR');
const LIMITE = 8;
const s = el;

const legenda = (nomes) => el('div', { class: 'legenda' }, nomes.map((n, i) => el('span', { key: i }, el('i', { style: { background: paleta(nomes.length)(i) } }), n)));

const teto = (v) => {
  if (v <= 4) return 4;
  const base = Math.pow(10, Math.floor(Math.log10(v)));
  return [1, 2, 4, 6, 8, 10].map((m) => m * base).find((m) => m >= v);
};

function eixos(largura, altura, m, max) {
  return [0, 1, 2, 3, 4].flatMap((i) => {
    const y = altura - m.b - ((altura - m.b - m.t) * i) / 4;
    return [
      s('line', { key: 'l' + i, x1: m.e, x2: largura - m.d, y1: y, y2: y, stroke: '#e6e8eb', 'stroke-width': 1, 'stroke-dasharray': i ? '3 4' : '0' }),
      s('text', { key: 't' + i, x: m.e - 6, y: y + 4, 'text-anchor': 'end' }, num((max * i) / 4)),
    ];
  });
}

// redesenha na largura disponível, para o texto manter o tamanho em qualquer tela
function Responsivo({ desenhar }) {
  const area = useRef(null);
  const [largura, setLargura] = useState(600);
  useEffect(() => {
    const no = area.current;
    if (!no || !window.ResizeObserver) return undefined;
    const medir = () => {
      const l = Math.round(no.clientWidth);
      if (l > 0) setLargura((a) => (Math.abs(l - a) > 2 ? l : a));
    };
    // no quadro seguinte, para a troca não disparar outra medição no mesmo ciclo
    const ro = new ResizeObserver(() => window.requestAnimationFrame(medir));
    ro.observe(no);
    medir();
    return () => ro.disconnect();
  }, []);
  return el('div', { ref: area, class: 'grafico-area' }, desenhar(largura));
}

function Linha({ series, expandido, L, sufixo }) {
  const [guia, setGuia] = useState(null);
  const svg = useRef(null);
  const pontos = series[0].pontos;
  const A = expandido ? 320 : 240, m = { e: 40, d: 12, t: 18, b: 26 };
  const max = teto(Math.max(...series.flatMap((x) => x.pontos.map((p) => p.valor))));
  const x = (i) => m.e + (pontos.length === 1 ? 0.5 : i / (pontos.length - 1)) * (L - m.e - m.d);
  const y = (v) => A - m.b - (v / max) * (A - m.b - m.t);
  const comparando = series.length > 1;
  const caminho = (pts) => pts.map((p, i) => (i ? 'L' : 'M') + x(i) + ' ' + y(p.valor)).join(' ');
  const d = caminho(pontos);
  // série diária: marca o pico; série acumulada (comparação): marca o valor de hoje
  const destaque = comparando ? pontos.length - 1 : pontos.reduce((a2, p, i) => (p.valor > pontos[a2].valor ? i : a2), 0);
  const fracoes = L < 430 ? [0, 0.5, 1] : [0, 0.25, 0.5, 0.75, 1];
  const marcas = [...new Set(fracoes.map((f) => Math.round(f * (pontos.length - 1))))];
  const mover = (e) => {
    const caixa = svg.current.getBoundingClientRect();
    const px = ((e.clientX - caixa.left) / caixa.width) * L;
    const i = Math.max(0, Math.min(pontos.length - 1, Math.round(((px - m.e) / (L - m.e - m.d)) * (pontos.length - 1))));
    setGuia(x(i));
    mostrarDica(svg.current, series.map((sr) => (sr.pontos[i] ? sr.pontos[i].rotulo + ': ' + num(sr.pontos[i].valor) + sufixo : '')).filter(Boolean).join('  ·  '), e.clientX, e.clientY);
  };
  return el('div', {},
    comparando && el('div', { class: 'legenda' },
      el('span', {}, el('i', { style: 'background: var(--serie-1)' }), 'Período atual'),
      el('span', {}, el('i', { style: 'background: #9aa5bd' }), 'Mesmo período do ano anterior')),
    el('svg', { ref: svg, viewBox: `0 0 ${L} ${A}`, class: 'grafico-svg', role: 'img', 'aria-label': series[0].nome + ' ao longo do período' },
      eixos(L, A, m, max),
      comparando && s('path', { d: caminho(series[1].pontos), fill: 'none', stroke: '#9aa5bd', 'stroke-width': 1.5, 'stroke-dasharray': '5 4', 'stroke-linejoin': 'round', class: 'traco-anterior' }),
      s('path', { d: d + ` L${x(pontos.length - 1)} ${A - m.b} L${x(0)} ${A - m.b} Z`, fill: 'var(--serie-1)', 'fill-opacity': 0.07, class: 'area' }),
      s('path', { d, fill: 'none', stroke: 'var(--serie-1)', 'stroke-width': 1.75, 'stroke-linejoin': 'round', class: 'traco', pathLength: 1 }),
      s('circle', { cx: x(destaque), cy: y(pontos[destaque].valor), r: 4, fill: 'var(--serie-1)', stroke: '#fff', 'stroke-width': 2 }),
      s('text', { x: x(destaque), y: y(pontos[destaque].valor) - 8, 'text-anchor': comparando ? 'end' : 'middle', class: 'valor' }, num(pontos[destaque].valor) + sufixo),
      marcas.map((i) => s('text', { key: 'r' + i, x: x(i), y: A - 6, 'text-anchor': i === 0 ? 'start' : i === pontos.length - 1 ? 'end' : 'middle' }, pontos[i].rotulo.slice(0, 5))),
      s('line', { y1: m.t, y2: A - m.b, x1: guia ?? 0, x2: guia ?? 0, stroke: '#7d9aa3', 'stroke-width': 1, opacity: guia === null ? 0 : 1 }),
      s('rect', {
        x: m.e, y: m.t, width: L - m.e - m.d, height: A - m.b - m.t, fill: 'transparent',
        onPointerMove: mover, onPointerLeave: () => { setGuia(null); esconderDica(); },
      })));
}

function Colunas({ series, expandido, L }) {
  const rotulos = series[0].pontos.map((p) => p.rotulo);
  const A = expandido ? 340 : 240, m = { e: 44, d: 6, t: 18, b: 42 };
  const max = teto(Math.max(1, ...series.flatMap((x) => x.pontos.map((p) => p.valor))));
  const faixa = (L - m.e - m.d) / rotulos.length;
  const largura = Math.min(16, (faixa - 14) / series.length - 2);
  const COR = paleta(series.length);
  return el('div', {}, s('svg', { viewBox: `0 0 ${L} ${A}`, class: 'grafico-svg', role: 'img', 'aria-label': series.map((x) => x.nome).join(', ') },
    eixos(L, A, m, max),
    rotulos.map((rotulo, i) => {
      const inicio = m.e + i * faixa + (faixa - series.length * (largura + 2)) / 2;
      // rótulos longos em até duas linhas
      const limite = Math.max(8, Math.floor(faixa / 7));
      const linhas = [''];
      for (const p of rotulo.split(' ')) {
        const ultima = linhas[linhas.length - 1];
        if (ultima && (ultima + ' ' + p).length > limite && linhas.length < 2) linhas.push(p);
        else linhas[linhas.length - 1] = ultima ? ultima + ' ' + p : p;
      }
      return s('g', { key: i },
        series.map((serie, j) => {
          const v = serie.pontos[i].valor;
          const h = (v / max) * (A - m.b - m.t);
          const bx = inicio + j * (largura + 2), by = A - m.b - h, r = Math.min(4, h);
          return s('g', { key: j },
            s('path', {
              d: `M${bx} ${A - m.b} V${by + r} Q${bx} ${by} ${bx + r} ${by} H${bx + largura - r} Q${bx + largura} ${by} ${bx + largura} ${by + r} V${A - m.b} Z`,
              fill: COR(j), class: 'coluna', ...dica(rotulo + ' · ' + serie.nome + ': ' + num(v)),
            }),
            (series.length <= 2 || expandido) && faixa / series.length >= 34
              ? s('text', { x: bx + largura / 2, y: by - 4, 'text-anchor': 'middle', class: 'valor' }, num(v)) : null);
        }),
        linhas.map((t, k) => s('text', { key: 'r' + k, x: m.e + i * faixa + faixa / 2, y: A - m.b + 14 + k * 13, 'text-anchor': 'middle' },
          t.length > limite + 2 ? t.slice(0, limite) + '…' : t)));
    })));
}

function linhasHorizontais(itens, max, expandido, sufixo = '', hrefDe = null) {
  const visiveis = expandido ? itens : itens.slice(0, LIMITE);
  return el('div', { class: 'barras-h' },
    visiveis.map((item) => el('div', { key: item.rotulo, class: 'barra-h' },
      hrefDe && hrefDe(item.rotulo)
        ? el('a', { class: 'nome', href: hrefDe(item.rotulo), title: 'Abrir ' + item.rotulo }, item.rotulo)
        : el('span', { class: 'nome' }, item.rotulo),
      el('span', { class: 'pista' }, item.partes.map((p, i) => (p.valor > 0
        ? el('i', { key: i, style: { width: `${(p.valor / max) * 100}%`, background: p.cor }, ...dica(item.rotulo + (p.nome ? ' · ' + p.nome : '') + ': ' + num(p.valor) + sufixo) })
        : null))),
      el('b', {}, num(item.total) + sufixo))),
    !expandido && itens.length > LIMITE && el('span', { class: 'mais' }, 'Mais ' + (itens.length - LIMITE) + ' em "Expandir".'));
}

function barrasH(series, expandido, percentual, hrefDe) {
  // séries com categorias diferentes viram gráficos separados, na mesma ordem
  return el('div', { class: 'pilha' }, series.map((serie, i) => {
    let pontos = serie.pontos;
    const porRegional = pontos.length > LIMITE;
    if (porRegional) pontos = [...pontos].sort((a, b) => b.valor - a.valor);
    const max = percentual ? 100 : Math.max(1, ...pontos.map((p) => p.valor));
    return el('div', { key: i }, el('div', { class: 'legenda' }, el('span', {}, serie.nome + (porRegional ? ' (maiores primeiro)' : ''))),
      linhasHorizontais(pontos.map((p) => ({ rotulo: p.rotulo, total: p.valor, partes: [{ valor: p.valor, cor: 'var(--serie-1)' }] })),
        max, expandido || series.length > 1, percentual ? '%' : '', hrefDe));
  }));
}

function empilhada(series, expandido, hrefDe, ordem) {
  const itens = series[0].pontos.map((p, i) => ({
    rotulo: p.rotulo,
    total: series.reduce((t, x) => t + x.pontos[i].valor, 0),
    partes: series.map((x, j) => ({ nome: x.nome, valor: x.pontos[i].valor, cor: paleta(series.length)(j) })),
  })).sort((a, b) => (ordem === 'az' ? 0 : b.total - a.total) || a.rotulo.localeCompare(b.rotulo, 'pt-BR'));
  return el('div', {}, legenda(series.map((x) => x.nome)), linhasHorizontais(itens, Math.max(1, ...itens.map((x) => x.total)), expandido, '', hrefDe));
}

function rosca(series) {
  const [feito, falta] = series[0].pontos;
  const total = feito.valor + falta.valor;
  const fracao = total ? feito.valor / total : 0;
  const R = 62, C = 2 * Math.PI * R;
  return el('div', { class: 'rosca' },
    s('svg', { viewBox: '0 0 160 160', role: 'img', 'aria-label': Math.round(fracao * 100) + '% respondidos' },
      s('circle', { cx: 80, cy: 80, r: R, fill: 'none', stroke: '#eceef1', 'stroke-width': 12, ...dica(falta.rotulo + ': ' + num(falta.valor)) }),
      fracao > 0 ? s('circle', { cx: 80, cy: 80, r: R, fill: 'none', stroke: 'var(--serie-1)', 'stroke-width': 12, 'stroke-linecap': 'butt', 'stroke-dasharray': `${C * fracao} ${C}`, transform: 'rotate(-90 80 80)', class: 'arco', ...dica(feito.rotulo + ': ' + num(feito.valor)) }) : null,
      s('text', { x: 80, y: 88, 'text-anchor': 'middle', class: 'centro-valor' }, Math.round(fracao * 100) + '%')),
    el('div', {},
      el('p', {}, el('strong', {}, num(feito.valor)), ' respondidos'),
      el('p', {}, el('strong', {}, num(falta.valor)), ' faltando')));
}

const numeros = (series) => el('div', { class: 'numeros' },
  series[0].pontos.map((p, i) => el('div', { key: i }, el('strong', {}, num(p.valor)), el('span', {}, p.rotulo))));

// minigráfico de apoio ao indicador, sem eixos
export function Minigrafico({ valores, anteriores }) {
  const L = 120, A = 32, max = Math.max(1, ...valores, ...(anteriores || []));
  const pos = (lista) => lista.map((v, i) => [(i / Math.max(1, lista.length - 1)) * (L - 4) + 2, A - 3 - (v / max) * (A - 6)]);
  const tracado = (xy) => xy.map(([px, py], i) => (i ? 'L' : 'M') + px.toFixed(1) + ' ' + py.toFixed(1)).join(' ');
  const xy = pos(valores), fim = xy[xy.length - 1];
  return s('svg', { viewBox: `0 0 ${L} ${A}`, class: 'minigrafico', 'aria-hidden': 'true' },
    anteriores && anteriores.length > 1 ? s('path', { d: tracado(pos(anteriores)), class: 'anterior' }) : null,
    s('path', { d: tracado(xy), pathLength: 1 }),
    s('circle', { cx: fim[0], cy: fim[1], r: 2.5 }));
}

export function Grafico({ quadro, resultado, expandido = false, hrefDe = null, ordem = 'tamanho' }) {
  const { series } = resultado;
  const temDados = series.some((x) => x.pontos.some((p) => p.valor > 0));
  if (!temDados) return el('p', { class: 'sem-dados' }, 'Sem entregas no período');
  switch (quadro.grafico) {
    case 'linha': return el(Responsivo, { desenhar: (L) => el(Linha, { series, expandido, L, sufixo: resultado.sufixo || '' }) });
    case 'barras': return el('div', {}, series.length > 1 && legenda(series.map((x) => x.nome)),
      el(Responsivo, { desenhar: (L) => el(Colunas, { series, expandido, L }) }));
    case 'barrasH': return barrasH(series, expandido, quadro.id === 'progresso', hrefDe);
    case 'empilhada': return empilhada(series, expandido, hrefDe, ordem);
    case 'rosca': return rosca(series);
    default: return numeros(series);
  }
}
