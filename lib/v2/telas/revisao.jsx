'use client';
import { useEffect, useRef } from 'react';
import { AEE } from '../aee.js';
import { botao, el, Fragmento, link, selo } from '../ui/h.js';
import { Formulario, mostrarGrupo } from '../ui/formulario.jsx';
import { aviso } from '../ui/ui.jsx';
import { adiar, descartarPendente } from '../ui/movimento.js';

// etapas de preenchimento mais a validação
const ETAPAS = () => [...AEE.GRUPOS.map((x) => x.titulo), 'Validação'];
const CURTOS = () => [...AEE.GRUPOS.map((x) => x.curto), 'Validação'];

const respostasAnteriores = (base, centroId, ano) => {
  const e = AEE.entregasDoCentro(base, centroId).find((x) => x.ano < ano);
  return e ? e.respostas : null;
};
const grupoMudou = (grupo, anterior, respostas) => !!anterior && grupo.topicos.some((id) => AEE.topicoAlterado(AEE.topico(id), anterior[id], respostas[id]));

function progresso(rascunho, atual) {
  const etapas = ETAPAS();
  const feitos = rascunho.confirmados.length;
  const numero = atual ? atual.n : etapas.length;
  return el('div', { class: 'revisao-progresso' },
    el('div', { class: 'linha-entre' }, el('strong', {}, 'Etapa ' + numero + ' de ' + etapas.length), el('span', { class: 'sub' }, etapas[numero - 1])),
    el('ol', { class: 'etapas', 'aria-label': 'Etapas da revisão', style: 'grid-template-columns:repeat(' + etapas.length + ',minmax(0,1fr))' }, CURTOS().map((nome, i) => {
      const feita = i < AEE.GRUPOS.length && rascunho.confirmados.includes(AEE.GRUPOS[i].id);
      return el('li', { key: i, class: i + 1 === numero ? 'atual' : feita ? 'feita' : '', 'aria-current': i + 1 === numero ? 'step' : null },
        el('i', { 'aria-hidden': 'true' }), el('span', {}, nome));
    })),
    el('span', { class: 'apenas-leitor' }, feitos + ' de ' + AEE.GRUPOS.length + ' etapas confirmadas'));
}

// validação: uma seção por etapa, com o que mudou neste ano em destaque
function resumo(ctx, centroId, rascunho, comLink) {
  const { base } = ctx.estado;
  const anterior = respostasAnteriores(base, centroId, rascunho.ano);
  const alterados = AEE.TOPICOS.filter((t) => anterior && AEE.topicoAlterado(t, anterior[t.id], rascunho.respostas[t.id])).length;
  return el('div', {},
    el('p', {}, el('strong', {}, !anterior ? 'Primeiro cadastro deste centro.'
      : alterados ? alterados + (alterados === 1 ? ' item mudou' : ' itens mudaram') + ' em relação ao ano anterior.' : 'Nada mudou em relação ao ano anterior.')),
    AEE.GRUPOS.map((grupo) => {
      const mudou = grupoMudou(grupo, anterior, rascunho.respostas);
      const falta = !rascunho.confirmados.includes(grupo.id);
      // o botão de corrigir fica na própria linha da seção: visível com ela aberta ou fechada, sem rolar até o fim
      return el('div', { key: grupo.id, class: 'grupo-conferencia' },
        el('details', { class: 'capitulo-conferencia', open: mudou || falta },
          el('summary', {}, el('span', {}, grupo.titulo),
            falta ? selo('Falta confirmar', 'ruim') : mudou ? selo('Alterado', 'alerta') : selo('Sem mudança', 'neutro'),
            comLink && botao('Corrigir', (e) => { e.preventDefault(); comLink(grupo.n); }, 'sec btn-pequeno botao-corrigir', { 'aria-label': 'Corrigir ' + grupo.titulo.toLowerCase() })),
          mostrarGrupo(grupo, rascunho.respostas, { base, anterior })));
    }));
}

const mensagem = (titulo, ...conteudo) => el('section', { class: 'vidro caixa-centro' }, el('h1', {}, titulo), conteudo);

function Etapa({ ctx, centro, rascunho, grupo, ir }) {
  const { base } = ctx.estado;
  const form = useRef(null);
  // o que está sendo digitado fica guardado: dá para sair e voltar sem perder
  const digitado = (rascunho.digitando || {})[grupo.id];
  const atual = { ...rascunho.respostas, ...(digitado || {}) };
  const anterior = respostasAnteriores(base, centro.id, rascunho.ano);
  const erros = AEE.errosDoGrupo(base, centro, grupo, atual);
  const invalido = Object.keys(erros).length > 0;
  // a avaliação é sempre perguntada; nas outras, algo faltando já abre em correção
  const sempreAberta = grupo.id === 'avaliacao';
  // na atualização a pessoa já escolheu corrigir esta parte: abre direto no formulário
  const corrigindo = sempreAberta || !!rascunho.atualizacao || !!digitado || invalido;

  const guardar = (respostas) => { descartarPendente(); AEE.revisao.guardarDigitacao(ctx.estado, centro.id, grupo.id, respostas, AEE.HOJE); };
  const avancar = () => ir(rascunho.atualizacao || grupo.n === AEE.GRUPOS.length ? 'conferencia' : grupo.n + 1);
  const gravar = (respostas, comFormulario) => {
    descartarPendente();
    const r = AEE.revisao.confirmar(ctx.estado, centro.id, grupo.id, respostas, AEE.HOJE);
    if (r.ok) avancar();
    else if (comFormulario) { guardar(respostas); form.current.mostrarErros(r.erros); }
  };
  useEffect(() => {
    if (corrigindo && invalido && !sempreAberta && form.current) form.current.mostrarErros(erros);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const doGrupo = Object.fromEntries(grupo.topicos.map((id) => [id, atual[id]]));
  const lembrar = () => adiar(() => AEE.revisao.guardarDigitacao(ctx.estado, centro.id, grupo.id, form.current.ler(), AEE.HOJE));
  const botoes = corrigindo
    ? [botao(rascunho.atualizacao ? 'Salvar' : 'Salvar e continuar', () => gravar(form.current.ler(), true), 'cta btn-grande', { key: 'a' })]
    : [botao('Corrigir', () => { guardar(doGrupo); ctx.redesenhar(); }, 'sec btn-grande', { key: 'a' }), botao('Está tudo certo', () => gravar(doGrupo), 'cta btn-grande', { key: 'b' })];

  const deTrabalhos = grupo.topicos.some((id) => AEE.topico(id).tipo === 'trabalho');
  const chamada = deTrabalhos && !corrigindo ? 'Isto é o que a casa informou no ano passado. Continua assim?'
    : corrigindo && !sempreAberta ? (deTrabalhos ? grupo.chamada : 'Ajuste o que for preciso. Campos com * são obrigatórios.') : grupo.chamada;
  return el('div', { class: 'revisao' }, rascunho.atualizacao ? null : progresso(rascunho, grupo),
    el('section', { class: 'vidro cartao-topico' },
      el('p', { class: 'sobretitulo' }, centro.apelido),
      el('div', { class: 'titulo-topico' }, el('h1', {}, grupo.titulo), !corrigindo && grupoMudou(grupo, anterior, atual) ? selo('Mudou neste ano', 'alerta') : null),
      el('p', { class: 'sub' }, chamada),
      // fora do rodapé, para não roubar espaço da tela no celular
      corrigindo && digitado && !sempreAberta && !rascunho.atualizacao
        ? el('p', {}, botao('Cancelar correção', () => { guardar(null); ctx.redesenhar(); }, 'sec btn-pequeno')) : null,
      corrigindo
        ? el(Formulario, { key: grupo.id + (digitado ? 'd' : ''), ref: form, ids: grupo.topicos, respostas: atual, base, grupo: true, aoMudar: lembrar })
        : mostrarGrupo(grupo, atual, { base, anterior }),
      el('div', { class: 'barra-passos' },
        rascunho.atualizacao ? botao('Voltar ao resumo', () => { guardar(null); ir('conferencia'); }, 'texto btn-grande')
          : grupo.n > 1 ? botao('Voltar', () => ir(grupo.n - 1), 'texto btn-grande') : el('span'),
        el('div', { class: 'direita' }, botoes))));
}

export function Revisao({ params: { c: centroId, passo }, ctx }) {
  const { estado } = ctx;
  const { base } = estado;
  const centro = AEE.centroPorId(base, centroId);
  const aberta = AEE.revisao.abrir(estado, centroId, AEE.HOJE);
  const ir = (p) => ctx.ir('#/revisao/' + centroId + '/' + p);
  const voltarAdmin = ctx.sessao && ctx.sessao.perfil !== 'centro' ? el('p', {}, link('Voltar ao sistema', AEE.inicioDe(ctx.sessao))) : null;
  const { rascunho, situacao } = aberta;

  // redirecionamentos acontecem depois de desenhar, para não mexer no endereço durante o desenho
  let destino = null, avisoDeEtapa = false;
  if (situacao !== 'encerrada') {
    if (situacao === 'finalizada') { /* sem redirecionar */ } else if (rascunho.atualizacao && (passo === undefined || passo === 'obrigado')) {
      destino = '#/revisao/' + centroId + '/conferencia';
    } else if (passo !== undefined) {
      const permitido = AEE.revisao.passoPermitido(rascunho, passo);
      if (String(permitido) !== String(passo)) { destino = '#/revisao/' + centroId + '/' + permitido; avisoDeEtapa = passo !== 'obrigado'; }
    }
  }
  useEffect(() => {
    if (!destino) return;
    ctx.substituir(destino);
    if (avisoDeEtapa) aviso('Conclua esta etapa antes de avançar.');
  }, [destino]); // eslint-disable-line react-hooks/exhaustive-deps
  if (destino) return null;

  if (situacao === 'encerrada') {
    return mensagem('Cadastro encerrado', el('p', { key: 'a' }, 'O período de atualização deste ano não está aberto. Fale com o coordenador da sua regional.'), voltarAdmin);
  }
  if (situacao === 'finalizada') {
    if (passo === 'obrigado' || passo === 'atualizado') {
      const atualizou = passo === 'atualizado';
      return mensagem(atualizou ? 'Informações atualizadas. Obrigado!' : 'Revisão concluída. Obrigado!',
        el('p', { key: 'a' }, atualizou ? 'As mudanças de ' + centro.apelido + ' já valem no cadastro.' : 'Os dados de ' + centro.apelido + ' foram entregues em ' + AEE.dataBR(rascunho.finalizadaEm) + '.'),
        el('p', { key: 'b', class: 'sub' }, 'O cadastro fica aberto o ano todo: se algo mudar, é só voltar por este mesmo endereço.'),
        botao('Ver os dados do centro', () => ctx.ir('#/revisao/' + centroId), 'cta', { key: 'c' }), voltarAdmin);
    }
    const atualizar = () => { AEE.revisao.atualizar(estado, centroId, AEE.HOJE); ir('conferencia'); };
    return el('div', { class: 'revisao' },
      el('section', { class: 'vidro cartao-topico' },
        el('p', { class: 'sobretitulo' }, centro.nome),
        el('div', { class: 'linha-entre' }, el('h1', {}, 'Cadastro ' + rascunho.ano + ' entregue'), botao('Atualizar informações', atualizar, 'cta')),
        el('p', { class: 'sub' }, 'Entregue em ' + AEE.dataBR(rascunho.finalizadaEm) + '. O cadastro fica aberto o ano todo: mudou algum horário, contato ou trabalho? Atualize quando precisar.'),
        resumo(ctx, centroId, rascunho), voltarAdmin));
  }

  if (passo === undefined) {
    const comecou = rascunho.confirmados.length > 0;
    return mensagem(comecou ? 'Continue de onde parou' : 'Revisão anual do cadastro',
      el('p', { key: 'a', class: 'sobretitulo' }, centro.nome),
      el('p', { key: 'b', class: 'intro-etapas' }, 'São ' + ETAPAS().length + ' etapas curtas'),
      el('ol', { key: 'c', class: 'lista-etapas' }, ETAPAS().map((nome) => el('li', { key: nome }, nome))),
      el('p', { key: 'd', class: 'sub' }, 'O que você já confirmou fica salvo. Dá para sair e voltar depois pelo mesmo link.'),
      comecou && el('p', { key: 'e' }, el('strong', {}, rascunho.confirmados.length + ' de ' + AEE.GRUPOS.length + ' etapas já confirmadas')),
      botao(comecou ? 'Continuar' : 'Começar', () => ir(AEE.revisao.passoPermitido(rascunho, 'abc')), 'cta btn-grande', { key: 'f' }),
      voltarAdmin);
  }

  const permitido = AEE.revisao.passoPermitido(rascunho, passo);
  if (permitido === 'conferencia') {
    const atualizando = !!rascunho.atualizacao;
    const sair = () => { AEE.revisao.descartarAtualizacao(estado, centroId); ctx.ir('#/revisao/' + centroId); };
    return el('div', { class: 'revisao' }, atualizando ? null : progresso(rascunho),
      el('section', { class: 'vidro cartao-topico' },
        el('p', { class: 'sobretitulo' }, centro.nome),
        el('h1', {}, atualizando ? 'Atualizar informações' : 'Validação'),
        el('p', { class: 'sub' }, atualizando
          ? 'Escolha a parte que mudou, corrija e salve. A data da entrega continua a mesma; a mudança fica no histórico.'
          : 'Confira o resumo. Depois de finalizar, dá para atualizar a qualquer momento do ano.'),
        resumo(ctx, centroId, rascunho, ir),
        el('div', { class: 'barra-passos' },
          atualizando ? botao('Cancelar', sair, 'texto btn-grande') : botao('Voltar', () => ir(AEE.GRUPOS.length), 'texto btn-grande'),
          el('div', { class: 'direita' }, botao(atualizando ? 'Salvar atualização' : 'Finalizar', () => {
            const r = AEE.revisao.finalizar(estado, centroId, AEE.HOJE);
            if (r.ok) { ir(atualizando ? 'atualizado' : 'obrigado'); return; }
            if (r.faltando.length) { aviso('Há uma etapa com pendência.'); ir(AEE.grupo(r.faltando[0]).n); }
          }, 'cta btn-grande')))));
  }
  const grupo = AEE.GRUPOS[permitido - 1];
  return el(Etapa, { key: grupo.id, ctx, centro, rascunho, grupo, ir });
}
