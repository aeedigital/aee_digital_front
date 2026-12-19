'use client';
// Carregamento do histórico do formulário antigo: quais telas dependem dele, a faixa de andamento e o esqueleto.
import { AEE } from '../index.js';
import { botao, el, icone } from './h.js';

const SEM_REGIONAL = 'sem-regional';

// telas que mostram números ou respostas vindos do histórico; as demais (entrada, revisão do centro) não esperam
const DE_TODAS = new Set(['painel', 'composicao', 'relatorio', 'regionais', 'centros', 'consulta']);
const DE_UMA = new Set(['regional', 'logins', 'ficha', 'historico', 'topico', 'consultaRegional', 'consultaCentro']);

/** Partes que a tela precisa já: null = a tela não depende do histórico; [] = depende de todas. */
export function partesDaTela(rota, base) {
  if (!rota || !rota.tela) return null;
  if (DE_TODAS.has(rota.tela)) return [];
  if (!DE_UMA.has(rota.tela)) return null;
  const p = rota.params || {};
  if (p.r) return [p.r];
  const centro = p.c && base.centros.find((c) => c.id === p.c);
  return centro ? [centro.regionalId || SEM_REGIONAL] : [];
}

const nomeDaParte = (parte, base) => {
  const r = base.regionais.find((x) => x.id === parte);
  return r ? r.nome : parte === SEM_REGIONAL ? 'Centros sem regional' : parte;
};

/** Faixa de andamento. Some sozinha quando tudo chegou: nada fica na tela depois. */
export function FaixaHistorico({ estado, tentarDeNovo }) {
  const h = estado.historico;
  if (!h || !h.partes.length || h.partes.every((p) => h.feitas.has(p))) return null;
  const total = h.partes.length, feitas = h.partes.filter((p) => h.feitas.has(p)).length;
  const falhou = [...h.falhas].filter((p) => h.partes.includes(p));
  const erro = falhou.length > 0;
  const nomes = falhou.map((p) => nomeDaParte(p, estado.base));
  return el('div', { class: 'faixa-historico' + (erro ? ' erro' : ''), role: 'status', 'aria-live': 'polite' },
    el('div', { class: 'linha-entre' },
      el('strong', {}, erro ? (nomes.length === 1 ? 'A regional ' + nomes[0] + ' não carregou' : nomes.length + ' regionais não carregaram') : 'Carregando o histórico das regionais'),
      el('span', {}, feitas + ' de ' + total)),
    el('div', { class: 'progresso', role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': String(total), 'aria-valuenow': String(feitas) },
      el('i', { style: { width: (feitas / total * 100) + '%' } })),
    el('p', {}, erro ? 'As outras seguem carregando. ' : 'Os números que dependem do histórico aparecem quando terminar, para você não ler um valor incompleto.',
      erro ? botao('Tentar de novo', tentarDeNovo, 'btn') : null));
}

/** Esqueleto no lugar da tela que ainda não pode mostrar números certos. */
export function EsqueletoDaTela() {
  const bloco = (k, cls) => el('div', { key: k, class: 'esqueleto ' + cls, 'aria-hidden': 'true' });
  return el('section', { class: 'esqueleto-tela', 'aria-busy': 'true', 'aria-label': 'Carregando dados' },
    bloco('t', 'e-titulo'),
    el('div', { class: 'e-cartoes' }, [0, 1, 2, 3].map((i) => el('div', { key: i, class: 'cartao' }, bloco('a', 'e-linha curta'), bloco('b', 'e-numero'), bloco('c', 'e-linha')))),
    el('div', { class: 'e-grade' }, [0, 1].map((i) => el('div', { key: i, class: 'cartao' }, bloco('a', 'e-linha curta'), bloco('b', 'e-grafico')))));
}
