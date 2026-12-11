'use client';
import { useEffect, useRef, useState } from 'react';
import { AEE } from '../aee.js';
import { botao, cabecalho, el, Fragmento, link, selo } from '../ui/h.js';
import { Formulario, mostrarTopico } from '../ui/formulario.jsx';
import { aviso, modal } from '../ui/ui.jsx';
import { guarda } from '../ui/movimento.js';

AEE.semAcento = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
AEE.dadosAtuais = (base, centro) => {
  const ultima = AEE.entregasDoCentro(base, centro.id)[0];
  return ultima ? ultima.respostas : AEE.respostasVazias(centro);
};

export const verRespostas = (base, titulo, respostas, opcoes = {}) => modal({
  titulo, largo: true,
  corpo: AEE.TOPICOS.map((t) => el('section', { key: t.id }, el('h3', {}, t.n + '. ' + t.titulo), mostrarTopico(t, respostas[t.id], { base, ...opcoes }))),
});

function resumoDoTopico(base, topico, resposta) {
  if (topico.tipo === 'trabalho' && resposta.oferece !== true) return 'Não temos este trabalho';
  // horários de atendimento: uma linha para cada
  if (topico.id === 'assistencia') return AEE.atendimentos({ assistencia: resposta }).join('\n') || 'A casa oferece';
  const textos = topico.campos.map((c) => AEE.textoDoValor(c, resposta.valores[c.id], base)).filter(Boolean);
  if (textos.length) return textos.slice(0, 2).join(' · ').slice(0, 110);
  return topico.tipo === 'trabalho' ? 'A casa oferece' : 'Sem respostas';
}

export function Ficha({ params: { c }, ctx }) {
  const { base } = ctx.estado;
  const centro = AEE.centroPorId(base, c);
  const admin = ctx.sessao.perfil === 'admin';
  const [q, setQ] = useState('');
  const respostas = AEE.dadosAtuais(base, centro);
  const regional = AEE.regionalPorId(base, centro.regionalId);
  const ultima = AEE.entregasDoCentro(base, centro.id)[0];
  const exterior = AEE.ehExterior(base, centro.regionalId);
  const busca = AEE.semAcento(q.trim());
  let visiveis = 0;

  const capitulos = AEE.GRUPOS.map((grupo) => {
    const itens = grupo.topicos.map(AEE.topico).map((t) => {
      const r = respostas[t.id];
      // a busca olha o título e os nomes dos campos
      const oculto = !!busca && !AEE.semAcento([t.titulo, ...t.campos.map((x) => x.rotulo)].join(' ')).includes(busca);
      if (!oculto) visiveis++;
      const pendencias = Object.keys(AEE.validarTopico(t, r, { exterior })).length;
      const cabeca = el('div', { class: 'linha-entre' }, el('h3', {}, t.titulo), pendencias ? selo('Falta preencher', 'ruim') : null);
      // administrador: resumo e atalho para alterar; coordenador: os dados completos, sem janela extra
      return admin
        ? el('a', { key: t.id, class: 'cartao-centro vidro', href: '#/centros/' + centro.id + '/topico/' + t.id, hidden: oculto },
          cabeca, el('span', { class: 'sub linhas' }, resumoDoTopico(base, t, r)), el('span', { class: 'link' }, 'Abrir e alterar'))
        : el('article', { key: t.id, class: 'cartao-centro cartao-completo vidro', hidden: oculto }, cabeca, mostrarTopico(t, r, { base }));
    });
    const todosOcultos = !!busca && itens.every((n) => n.props.hidden);
    return el('section', { key: grupo.id, hidden: todosOcultos }, el('h2', {}, grupo.titulo), el('div', { class: admin ? 'grade' : 'grade grade-larga' }, itens));
  });

  return el(Fragmento, {},
    el('p', {}, ctx.sessao.perfil === 'admin' ? link('← Centros', '#/centros') : link('← Minha regional', AEE.inicioDe(ctx.sessao))),
    cabecalho(centro.nome, el('span', { class: 'titulo-com-selo' }, selo(centro.status), (regional ? 'Regional ' + regional.nome : 'Sem regional') + (ultima ? ' · dados do cadastro ' + ultima.ano + (ultima.origem === 'admin' ? ', atualizados pela administração' : '') : ' · sem cadastro entregue')),
      link('Histórico', '#/centros/' + centro.id + '/historico', 'btn')),
    el('div', { class: 'filtros vidro' }, el('label', { class: 'rotulo' }, el('span', {}, 'Buscar informação neste centro'),
      el('input', { type: 'search', class: 'campo', placeholder: 'Ex.: CNPJ, WhatsApp, horário', 'aria-label': 'Buscar informação', value: q, onInput: (e) => setQ(e.target.value) }))),
    el('div', { class: 'pilha' }, capitulos, el('p', { class: 'sem-dados', hidden: visiveis > 0 }, 'Nenhum tópico com essa informação.')));
}

export function Topico({ params: { c, t }, ctx }) {
  const { base } = ctx.estado;
  const centro = AEE.centroPorId(base, c);
  const topico = AEE.topico(t);
  const resposta = AEE.dadosAtuais(base, centro)[t];
  const trabalho = topico.tipo === 'trabalho';
  const [oferece, setOferece] = useState(!trabalho || resposta.oferece === true);
  const form = useRef(null);
  const inicial = useRef(null);
  const voltar = () => ctx.ir('#/centros/' + c);

  const lerTudo = () => (oferece ? form.current.ler()[t] : { oferece: false, valores: {} });
  const ofereceRef = useRef(oferece);
  ofereceRef.current = oferece;
  useEffect(() => {
    // o que a pessoa já digitou fica protegido contra saída sem salvar
    const ler = () => (ofereceRef.current ? form.current.ler()[t] : { oferece: false, valores: {} });
    if (inicial.current === null) inicial.current = JSON.stringify(ler());
    guarda.atual = () => JSON.stringify(ler()) !== inicial.current;
    return () => { guarda.atual = null; };
  }, [t]);

  const salvar = () => {
    const nova = lerTudo();
    const r = AEE.editarComoAdmin(ctx.estado, c, t, nova, AEE.HOJE);
    if (!r.ok) { form.current.mostrarErros({ [t]: r.erros }); return; }
    guarda.atual = null;
    voltar();
    setTimeout(() => aviso('"' + topico.titulo + '" salvo.'), 0);
  };

  return el('div', { class: 'revisao' },
    el('p', {}, link('← Ficha de ' + centro.apelido, '#/centros/' + c)),
    el('section', { class: 'vidro cartao-topico' },
      el('p', { class: 'sobretitulo' }, centro.nome),
      el('h1', {}, topico.titulo),
      el('p', { class: 'sub' }, 'A alteração vale na hora, entra no histórico e não conta como revisão anual.'),
      topico.ajuda && t !== 'centro' ? el('p', { class: 'ajuda' }, topico.ajuda) : null,
      trabalho ? el('fieldset', { class: 'escolha' }, el('legend', {}, 'O centro tem este trabalho?'),
        el('div', { class: 'opcoes' }, [[true, 'Sim'], [false, 'Não']].map(([v, texto]) => el('label', { key: texto },
          el('input', { type: 'radio', name: 'oferece', checked: oferece === v, onChange: () => setOferece(v) }), texto)))) : null,
      el(Formulario, { ref: form, ids: [t], respostas: { [t]: resposta }, base, grupo: false, visivel: oferece }),
      el('div', { class: 'barra-passos' }, botao('Cancelar', voltar, 'texto btn-grande'),
        el('div', { class: 'direita' }, botao('Salvar', salvar, 'cta btn-grande')))));
}
