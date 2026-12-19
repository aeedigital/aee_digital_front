'use client';
// Formulários do cadastro (campos controlados) e a leitura dos dados em modo "somente ver".
import { forwardRef, useEffect, useId, useImperativeHandle, useRef, useState } from 'react';
import { AEE } from '../aee.js';
import { botao, campoRotulado, el, Fragmento } from './h.js';
import { temMascara } from '../core/mascara.js';

// ----- somente leitura -----

export function mostrarTopico(topico, resposta, { pessoalOculto = false, base, anterior = null, ocultarVazios = false } = {}) {
  const antesTinha = anterior && topico.tipo === 'trabalho' ? anterior.oferece === true : null;
  if (topico.tipo === 'trabalho' && resposta.oferece !== true) {
    return el('div', { class: 'nao-temos' }, 'Não temos este trabalho',
      antesTinha ? el('small', { class: 'antes' }, 'No ano anterior, o centro tinha este trabalho.') : null);
  }
  const mudados = anterior ? new Set(AEE.camposAlterados(topico, anterior, resposta).map((c) => c.id)) : new Set();
  let campos = topico.campos.filter((c) => !(pessoalOculto && c.pessoal));
  if (ocultarVazios) campos = campos.filter((c) => !AEE.valorVazio(c, resposta.valores[c.id]));
  if (topico.tipo === 'trabalho' && !topico.campos.length) {
    return el('div', { class: 'nao-temos' }, 'A casa oferece este trabalho',
      antesTinha === false ? el('small', { class: 'antes' }, 'No ano anterior, o centro não oferecia.') : null);
  }
  if (!campos.length) return el('p', { class: 'sub' }, 'Sem informações para mostrar.');
  return el('dl', { class: 'dados' }, campos.map((c) => {
    const texto = AEE.textoDoValor(c, resposta.valores[c.id], base);
    const antes = mudados.has(c.id) ? AEE.textoDoValor(c, anterior.valores[c.id], base) || 'sem resposta' : null;
    return el('div', { key: c.id, class: antes ? 'mudou' : null }, el('dt', {}, c.rotulo),
      el('dd', { class: texto ? null : 'sem' }, texto || 'Sem resposta',
        antes ? el('small', { class: 'antes' }, 'Antes: ' + antes) : null));
  }));
}

const textoDaOferta = (topico, r, base) => {
  if (r.oferece !== true) return 'Não';
  const detalhes = topico.campos.map((c) => AEE.textoDoValor(c, r.valores[c.id], base)).filter(Boolean);
  // vários horários ficam um por linha
  return ['Sim', ...detalhes].join(topico.campos.some((c) => c.tipo === 'agendas') ? '\n' : ' · ');
};

function mostrarTrabalhos(grupo, respostas, { base, anterior }) {
  const linhas = grupo.topicos.flatMap((id) => {
    const topico = AEE.topico(id);
    const r = respostas[id];
    if (topico.tipo === 'trabalho') {
      const mudou = !!anterior && AEE.topicoAlterado(topico, anterior[id], r);
      return [[topico.titulo, textoDaOferta(topico, r, base), mudou ? textoDaOferta(topico, anterior[id], base) : null]];
    }
    const mudados = anterior ? new Set(AEE.camposAlterados(topico, anterior[id], r).map((c) => c.id)) : new Set();
    return topico.campos.map((c) => [c.rotulo, AEE.textoDoValor(c, r.valores[c.id], base) || 'Sem resposta',
      mudados.has(c.id) ? AEE.textoDoValor(c, anterior[id].valores[c.id], base) || 'sem resposta' : null]);
  });
  return el('dl', { class: 'dados dados-trabalhos' }, linhas.map(([nome, valor, antes], i) => el('div', { key: i, class: antes ? 'mudou' : null },
    el('dt', {}, nome), el('dd', { class: valor.startsWith('Sim') ? 'sim' : null }, valor,
      antes ? el('small', { class: 'antes' }, 'Antes: ' + antes) : null))));
}

export function mostrarGrupo(grupo, respostas, { base, anterior = null } = {}) {
  if (grupo.topicos.some((id) => AEE.topico(id).tipo === 'trabalho')) return mostrarTrabalhos(grupo, respostas, { base, anterior });
  return el('div', { class: 'secoes' }, grupo.topicos.map((id) => {
    const topico = AEE.topico(id);
    return el('section', { key: id }, el('h2', {}, topico.titulo),
      mostrarTopico(topico, respostas[id], { base, anterior: anterior && anterior[id] }),
      id === 'centro' ? el('p', { class: 'ajuda' }, topico.ajuda) : null);
  }));
}

// ----- edição -----

const MODOS = { email: 'email', tel: 'tel', cep: 'numeric', cnpj: 'numeric', url: 'url', rede: 'url' };
const agendaVazia = () => ({ dia: '', hora: '' });
const inicial = (campo, valor) => {
  if (campo.tipo === 'agenda') return { dia: (valor && valor.dia) || '', hora: (valor && valor.hora) || '' };
  if (campo.tipo === 'agendas') return valor && valor.length ? valor.map((a) => ({ dia: a.dia || '', hora: a.hora || '' })) : [agendaVazia()];
  if (campo.tipo === 'nivel') return valor || '';
  if (campo.tipo === 'simnao') return valor === true || valor === false ? valor : null;
  return valor === undefined || valor === null ? '' : String(valor);
};
// valor guardado no formato que a validação e a API esperam
const lido = (campo, v) => {
  if (campo.tipo === 'agenda') return { dia: v.dia, hora: v.hora };
  if (campo.tipo === 'agendas') return v.filter((a) => a.dia || a.hora).map((a) => ({ dia: a.dia, hora: a.hora }));
  if (campo.tipo === 'nivel' || campo.tipo === 'simnao') return v;
  return campo.tipo === 'url' || campo.tipo === 'rede' ? AEE.normalizarUrl(v) : String(v).trim();
};

function AgendaLinha({ valor, aoMudar, idDia }) {
  return el('div', { class: 'agenda-linha' },
    campoRotulado('Dia da semana', el('select', { id: idDia, value: valor.dia, onChange: (e) => aoMudar({ ...valor, dia: e.target.value }) },
      el('option', { value: '' }, 'Escolha o dia'), AEE.DIAS.map((d) => el('option', { key: d, value: d }, d)))),
    campoRotulado('Horário', el('input', { type: 'time', value: valor.hora, onChange: (e) => aoMudar({ ...valor, hora: e.target.value }) })));
}

function Agendas({ campo, valor, aoMudar, erro }) {
  const foco = useRef(null);
  const base = useId();
  useEffect(() => {
    if (foco.current === null) return;
    const no = document.getElementById(base + '-' + foco.current);
    foco.current = null;
    if (no) no.focus();
  });
  const trocar = (i, nova) => aoMudar(valor.map((a, k) => (k === i ? nova : a)));
  return el('fieldset', { class: 'horarios' + (erro ? ' com-erro' : '') }, el('legend', {}, campo.rotulo + (campo.obrigatorio ? ' *' : '')),
    el('p', { class: 'sub' }, 'Uma linha para cada atendimento. Se há manhã e tarde no mesmo dia, adicione duas.'),
    el('div', { class: 'lista-horarios' }, valor.map((a, i) => el('fieldset', { key: i, class: 'horario' },
      el('legend', { class: 'apenas-leitor' }, 'Dia e horário'),
      el('div', { class: 'linha-entre' }, el('strong', {}, 'Atendimento ' + (i + 1)),
        botao('Remover', () => { foco.current = Math.min(i, valor.length - 2); aoMudar(valor.filter((_, k) => k !== i)); }, 'texto btn-pequeno',
          { 'aria-label': 'Remover atendimento ' + (i + 1), disabled: valor.length === 1 })),
      el(AgendaLinha, { valor: a, aoMudar: (n) => trocar(i, n), idDia: base + '-' + i })))),
    el('div', { class: 'linha-entre' },
      botao('+ Adicionar outro dia ou horário', () => { foco.current = valor.length; aoMudar([...valor, agendaVazia()]); }, 'sec'),
      el('span', { class: 'sub', 'aria-live': 'polite' }, valor.length + (valor.length === 1 ? ' horário' : ' horários') + ' por semana')),
    erro ? el('span', { class: 'erro', role: 'alert' }, erro) : null);
}

function Campo({ campo, valor, aoMudar, base, erro, id }) {
  const rotulo = campo.rotulo + (campo.obrigatorio ? ' *' : '');
  const invalido = erro ? 'true' : 'false';
  const msg = erro ? el('span', { class: 'erro', role: 'alert' }, erro) : null;
  if (campo.tipo === 'agenda') {
    return el('div', { class: 'agenda-linha' + (erro ? ' com-erro' : '') }, el(AgendaLinha, { valor, aoMudar, idDia: id }), msg);
  }
  if (campo.tipo === 'agendas') return el(Agendas, { campo, valor, aoMudar, erro });
  if (campo.tipo === 'nivel') {
    return el('fieldset', { class: 'niveis' + (erro ? ' com-erro' : '') }, el('legend', {}, rotulo),
      campo.opcoes.map((v) => el('label', { key: v }, el('input', { type: 'radio', name: id, value: v, checked: valor === v, 'aria-invalid': invalido, onChange: () => aoMudar(v) }),
        el('span', {}, el('strong', {}, v), ': ' + campo.descricoes[v]))), msg);
  }
  if (campo.tipo === 'simnao') {
    return el('fieldset', { class: 'escolha' + (erro ? ' com-erro' : '') }, el('legend', {}, rotulo),
      el('div', { class: 'opcoes' }, [['Sim', true], ['Não', false]].map(([t, v]) => el('label', { key: t },
        el('input', { type: 'radio', name: id, value: String(v), checked: valor === v, 'aria-invalid': invalido, onChange: () => aoMudar(v) }), t))), msg);
  }
  let entrada;
  if (campo.tipo === 'lista') {
    const opcoes = campo.fonte === 'regionais' ? base.regionais.map((r) => [r.id, r.nome]) : campo.opcoes.map((o) => [o, o]);
    entrada = el('select', { id, value: valor, 'aria-invalid': invalido, onChange: (e) => aoMudar(e.target.value) },
      el('option', { value: '' }, 'Escolha uma opção'), opcoes.map(([v, t]) => el('option', { key: v, value: v }, t)));
  } else if (campo.tipo === 'textao') {
    entrada = el('textarea', { id, value: valor, maxlength: 4000, 'aria-invalid': invalido, onChange: (e) => aoMudar(e.target.value) });
  } else {
    const url = campo.tipo === 'url' || campo.tipo === 'rede';
    entrada = el('input', {
      id, type: campo.tipo === 'data' ? 'date' : 'text', inputmode: MODOS[campo.tipo], maxlength: 200, 'aria-invalid': invalido,
      autocapitalize: url ? 'none' : null, spellcheck: url ? 'false' : null, value: valor,
      onChange: (e) => aoMudar(temMascara(campo.tipo) ? AEE.aplicarMascara(campo.tipo, e.target.value) : e.target.value),
    });
  }
  return el('label', { class: 'rotulo' + (erro ? ' com-erro' : '') }, el('span', {}, rotulo), entrada, msg);
}

// Formulário de um conjunto de tópicos. Por ref expõe ler() (respostas por tópico) e mostrarErros({topico: {campo: mensagem}}).
//  - trabalhos: "oferecer" fica numa pergunta Sim/Não por tópico (modo grupo) ou é controlado por fora (modo tópico único).
export const Formulario = forwardRef(function Formulario({ ids, respostas, base, grupo = true, visivel = true, aoMudar }, ref) {
  const prefixo = useId();
  const [estado, setEstado] = useState(() => Object.fromEntries(ids.map((id) => {
    const t = AEE.topico(id), r = respostas[id];
    return [id, { oferece: t.tipo === 'trabalho' ? (grupo ? r.oferece === true : true) : true, valores: Object.fromEntries(t.campos.map((c) => [c.id, inicial(c, r.valores[c.id])])) }];
  })));
  const [erros, setErros] = useState({});
  const atual = useRef(estado);
  atual.current = estado;
  const primeira = useRef(true);
  const focar = useRef(false);
  const raiz = useRef(null);

  useEffect(() => {
    if (primeira.current) { primeira.current = false; return; }
    if (aoMudar) aoMudar();
  }, [estado]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!focar.current) return;
    focar.current = false;
    const primeiro = raiz.current && raiz.current.querySelector('[aria-invalid="true"]');
    if (primeiro) primeiro.focus();
  }, [erros]);

  useImperativeHandle(ref, () => ({
    ler: () => Object.fromEntries(ids.map((id) => {
      const t = AEE.topico(id), e = atual.current[id];
      if (t.tipo === 'trabalho' && !e.oferece) return [id, { oferece: false, valores: {} }];
      const valores = Object.fromEntries(t.campos.map((c) => [c.id, lido(c, e.valores[c.id])]));
      return [id, t.tipo === 'trabalho' ? { oferece: true, valores } : { valores }];
    })),
    mostrarErros: (porTopico) => { focar.current = true; setErros(porTopico || {}); },
  }), [ids]);

  const mudar = (id, campoId, v) => setEstado((e) => ({ ...e, [id]: { ...e[id], valores: { ...e[id].valores, [campoId]: v } } }));
  const campos = (id) => AEE.topico(id).campos.map((c) => el(Campo, {
    key: c.id, campo: c, base, valor: estado[id].valores[c.id], id: prefixo + id + c.id, erro: (erros[id] || {})[c.id],
    aoMudar: (v) => mudar(id, c.id, v),
  }));
  const topico = (id) => {
    const t = AEE.topico(id);
    if (t.tipo === 'trabalho' && grupo) {
      const nome = prefixo + id + 'of';
      const e = estado[id];
      return el('div', { key: id, class: 'oferta' },
        el('div', { class: 'escolha pergunta', role: 'radiogroup', 'aria-labelledby': nome + '-titulo' },
          el('span', { class: 'pergunta-titulo', id: nome + '-titulo' }, t.titulo),
          el('div', { class: 'opcoes' }, [[true, 'Sim'], [false, 'Não']].map(([v, texto]) => el('label', { key: texto },
            el('input', { type: 'radio', name: nome, checked: e.oferece === v, onChange: () => setEstado((x) => ({ ...x, [id]: { ...x[id], oferece: v } })) }), texto)))),
        t.campos.length ? el('div', { class: 'oferta-extras', hidden: !e.oferece }, campos(id)) : null);
    }
    if (grupo) {
      return el('section', { key: id }, el('h2', {}, t.titulo),
        t.ajuda && id !== 'centro' ? el('p', { class: 'ajuda' }, t.ajuda) : null,
        el('div', { class: 'formulario' }, camposComAjuda(t, id)));
    }
    return null;
  };
  // a explicação sobre a divulgação fica junto da pergunta
  const camposComAjuda = (t, id) => AEE.topico(id).campos.map((c, i) => (c.id === 'autorizaSite' && t.ajuda
    ? [el('p', { key: 'a' + i, class: 'ajuda' }, t.ajuda), campos(id)[i]] : campos(id)[i])).flat();
  const deTrabalhos = ids.some((id) => AEE.topico(id).tipo === 'trabalho');
  return grupo
    ? el('div', { ref: raiz, class: 'formulario secoes' + (deTrabalhos ? ' secoes-trabalhos' : '') }, ids.map(topico))
    : el('div', { ref: raiz, class: 'formulario', hidden: !visivel }, camposComAjuda(AEE.topico(ids[0]), ids[0]));
});
