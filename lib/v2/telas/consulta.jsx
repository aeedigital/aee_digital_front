'use client';
import { AEE } from '../aee.js';
import { cabecalho, el, Fragmento, link } from '../ui/h.js';
import { mostrarTopico } from '../ui/formulario.jsx';

const AVISO = 'Dados atuais, somente para leitura. Nomes, telefones e e-mails de pessoas não aparecem (LGPD).';

export function Consulta({ ctx }) {
  return el(Fragmento, {},
    cabecalho('Consulta pública', AVISO),
    el('div', { class: 'grade' }, ctx.estado.base.regionais.map((r) => el('a', { key: r.id, class: 'cartao-centro vidro', href: '#/consulta/' + r.id },
      el('span', { class: 'sobretitulo' }, 'Regional'), el('h3', {}, r.nome), el('span', { class: 'sub' }, r.pais), el('span', { class: 'link' }, 'Ver centros')))));
}

export function ConsultaRegional({ params: { r }, ctx }) {
  const { base } = ctx.estado;
  const regional = AEE.regionalPorId(base, r);
  return el(Fragmento, {},
    el('p', {}, link('← Voltar para regionais', '#/consulta')),
    cabecalho(regional.nome, 'Consulta pública'),
    el('div', { class: 'grade' }, AEE.centrosAtivos(base).filter((c) => c.regionalId === r)
      .map((c) => el('a', { key: c.id, class: 'cartao-centro vidro', href: '#/consulta/' + r + '/' + c.id },
        el('h3', {}, c.apelido), el('span', { class: 'sub' }, c.nome), el('span', { class: 'link' }, 'Ver respostas')))));
}

export function ConsultaCentro({ params: { r, c }, ctx }) {
  const { base } = ctx.estado;
  const centro = AEE.centroPorId(base, c);
  const respostas = AEE.dadosAtuais(base, centro);
  // fora da consulta: dados pessoais, textos livres e a nota dada ao cadastro
  const topicos = AEE.topicosPublicos(respostas);
  return el(Fragmento, {},
    el('p', {}, link('← Voltar para centros', '#/consulta/' + r)),
    cabecalho(centro.nome, AVISO),
    topicos.length ? el('div', { class: 'quadros' }, topicos.map((t) => el('section', { key: t.id, class: 'quadro cartao' },
      el('h2', {}, t.titulo), mostrarTopico(t, respostas[t.id], { base, pessoalOculto: true, ocultarVazios: true }))))
      : el('p', { class: 'sem-dados cartao' }, 'Este centro não autorizou a divulgação dos dados.'));
}
