'use client';
import { useState } from 'react';
import { AEE } from '../aee.js';
import { el } from '../ui/h.js';
import { aviso, baixarApresentacao, modal } from '../ui/ui.jsx';

function Escolha({ slides, dados, marcados }) {
  const [, atualizar] = useState(0);
  const n = slides.filter((s) => marcados.has(s.id)).reduce((t, s) => t + s.quantidade, 0);
  return el('div', {},
    el('p', {}, `${dados.escopo} · ${dados.periodo}`),
    el('p', { class: 'ajuda' }, 'Os números e destaques saem dos dados desta tela. Escolha os slides que entram.'),
    el('div', { class: 'lista-slides' }, slides.map((s) => el('label', { key: s.id, class: 'escolha-slide' },
      el('input', {
        type: 'checkbox', checked: marcados.has(s.id),
        onChange: (e) => { if (e.target.checked) marcados.add(s.id); else marcados.delete(s.id); atualizar((v) => v + 1); },
      }),
      el('span', {}, s.nome, s.quantidade > 1 ? el('small', {}, ` (${s.quantidade} slides)`) : null)))),
    el('p', { class: 'ajuda', role: 'status' }, n === 1 ? '1 slide será gerado.' : n + ' slides serão gerados.'));
}

// Janela "Exportar apresentação": escolhe os slides e baixa o .pptx. filtro: { de, ate, regionalId }
export function abrirDialogoApresentacao(base, filtro) {
  const dados = AEE.dadosApresentacao(base, filtro, AEE.HOJE);
  const slides = AEE.slidesDaApresentacao(dados);
  const marcados = new Set(slides.filter((s) => !s.opcional).map((s) => s.id));
  modal({
    titulo: 'Exportar apresentação',
    corpo: el(Escolha, { slides, dados, marcados }),
    acoes: [
      { texto: 'Cancelar' },
      {
        texto: 'Baixar apresentação', tipo: 'cta',
        aoClicar: () => {
          if (!marcados.size) { aviso('Marque ao menos um slide.'); return false; }
          const nome = 'apresentacao_' + (filtro.regionalId ? AEE.slug(dados.escopo) : 'todas-as-regionais') + '_' + filtro.de + '_a_' + filtro.ate + '.pptx';
          baixarApresentacao(nome, AEE.criarApresentacao(dados, [...marcados]));
          return true;
        },
      },
    ],
  });
}
