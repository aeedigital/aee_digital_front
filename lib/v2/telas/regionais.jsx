'use client';
import { useState } from 'react';
import { AEE } from '../aee.js';
import { botao, cabecalho, campoRotulado, el, Fragmento, iniciais, link, selo, tabela } from '../ui/h.js';
import { Menu, aviso, baixarPlanilha, modal, confirmar } from '../ui/ui.jsx';
import { abrirDialogoApresentacao } from './apresentacao-dialogo.jsx';

// o cadastro fica aberto o ano todo: o resumo considera o ano inteiro
export function doPeriodo(estado) {
  const aberto = estado.base.periodos[estado.base.periodos.length - 1];
  return { de: aberto.ano + '-01-01', ate: aberto.ano + '-12-31', ano: aberto.ano };
}

const barraProgresso = (feitos, total, rotulo) => el('div', {
  class: 'trilho', role: 'progressbar', 'aria-label': rotulo, 'aria-valuemin': 0, 'aria-valuemax': total, 'aria-valuenow': feitos,
}, el('i', { style: { width: (total ? (feitos / total) * 100 : 0) + '%' } }));

// a coordenação pode vir só como identificador interno (24 caracteres hexadecimais): não é um nome para mostrar
const nomeDaCoordenacao = (v) => (v && !/^[0-9a-f]{24}$/i.test(String(v)) ? String(v) : 'Não informada');

export function Regionais({ ctx }) {
  const { base } = ctx.estado;
  const periodo = doPeriodo(ctx.estado);
  return el(Fragmento, {},
    cabecalho('Regionais', 'Cadastro ' + periodo.ano + ', aberto o ano todo', link('Composição das regionais', '#/composicao', 'btn')),
    el('div', { class: 'grade' }, base.regionais.map((r) => {
      const rec = AEE.recorte(base, { ...periodo, regionalId: r.id });
      const feitos = rec.entregas.length, total = rec.centros.length;
      const p = total ? Math.round((feitos / total) * 100) : 0;
      return el('a', { key: r.id, class: 'cartao-centro vidro', href: '#/regionais/' + r.id },
        el('div', { class: 'linha-entre' }, el('h3', {}, r.nome), selo(AEE.statusProgresso(p))),
        el('div', { class: 'linha-entre' }, el('span', { class: 'progresso-num' }, String(feitos)), el('span', { class: 'sub' }, 'de ' + total)),
        barraProgresso(feitos, total, 'Progresso de ' + r.nome),
        el('strong', {}, p + '% concluído'));
    })));
}

const faltasDa = (base, centro, respostas) => {
  const exterior = AEE.ehExterior(base, centro.regionalId);
  return AEE.TOPICOS.map((t) => ({ topico: t, total: Object.keys(AEE.validarTopico(t, respostas[t.id], { exterior })).length })).filter((x) => x.total);
};

function Analise({ ctx, centro, entrega, comFalta, faltantes, fechar }) {
  const { estado } = ctx;
  const { base } = estado;
  const [situacao, setSituacao] = useState('');
  const [frequente, setFrequente] = useState('');
  const analise = entrega.analise;
  const respostas = entrega.respostas;
  const auto = AEE.textoDoValor(AEE.topico('autoavaliacao').campos[0], respostas.autoavaliacao.valores.situacao);
  const pendencias = [comFalta.length ? 'preencher ' + comFalta.map((x) => x.topico.titulo).join(', ') : '', analise ? '' : 'coordenador finalizar análise'].filter(Boolean).join(' · ');
  const escolha = (opcoes, valor, definir) => el('select', { value: valor, onChange: (e) => definir(e.target.value) },
    el('option', { value: '' }, 'Escolha uma opção'), opcoes.map((o) => el('option', { key: o, value: o }, o)));
  const finalizar = () => confirmar('Finalizar análise',
    'Confirmar a análise de ' + centro.apelido + '? Situação: ' + situacao + '. Frequente nas reuniões: ' + frequente + '.',
    () => { AEE.dados.analisar(estado, centro, entrega, { situacao, frequente }, AEE.HOJE); ctx.redesenhar(); fechar(); aviso('Análise finalizada.'); }, 'Finalizar');
  return el(Fragmento, {},
    el('dl', { class: 'dados' }, [['Autoavaliação do centro', auto || 'Sem resposta'], ['Perguntas faltantes', String(faltantes)], ['Pendências', pendencias || 'nenhuma'],
      ...(analise ? [['Situação', analise.situacao], ['Foi frequente nas reuniões', analise.frequente], ['Finalizada em', AEE.dataBR(analise.finalizadaEm)]] : [])]
      .map(([t, v]) => el('div', { key: t }, el('dt', {}, t), el('dd', {}, v)))),
    analise ? null : el(Fragmento, {},
      el('h3', {}, 'Perguntas do coordenador'),
      campoRotulado('Situação', escolha(AEE.OPCOES_COORDENADOR.situacao, situacao, setSituacao)),
      campoRotulado('Foi frequente nas reuniões', escolha(AEE.OPCOES_COORDENADOR.frequente, frequente, setFrequente)),
      botao('Finalizar análise', finalizar, 'cta', { disabled: faltantes > 0 || !(situacao && frequente) })));
}

function abrirAnalise(ctx, centro, entrega) {
  const { base } = ctx.estado;
  if (!entrega) {
    modal({ titulo: centro.apelido, corpo: [el('p', { key: 'a' }, 'O centro ainda não entregou a revisão deste ano. A análise fica disponível depois da entrega.'),
      botao('Finalizar análise', null, 'cta', { key: 'b', disabled: true })] });
    return;
  }
  const comFalta = faltasDa(base, centro, entrega.respostas);
  const janela = modal({ titulo: centro.apelido, corpo: el(Analise, { ctx, centro, entrega, comFalta, faltantes: comFalta.reduce((n, x) => n + x.total, 0), fechar: () => janela.fechar() }) });
}

function linhaDoCentro(ctx, centro, entrega) {
  const analise = entrega && entrega.analise;
  const situacao = !entrega ? 'Falta responder' : analise ? 'Análise finalizada' : 'Aguarda análise';
  const rotulo = !entrega ? 'Detalhes' : analise ? 'Ver análise' : 'Analisar';
  return [
    el('span', { class: 'com-avatar' }, el('span', { class: 'avatar', 'aria-hidden': 'true' }, iniciais(centro.apelido)),
      el('span', { class: 'duas-linhas' }, link(centro.nome, '#/centros/' + centro.id, 'link-linha'), el('small', {}, centro.apelido))),
    selo(situacao),
    // o que o coordenador decidiu na análise, sem precisar abrir o centro
    analise ? selo(analise.situacao) : '—',
    entrega ? AEE.dataBR(entrega.entregueEm) : '—',
    el('div', { class: 'acoes acoes-linha' },
      botao(rotulo, () => abrirAnalise(ctx, centro, entrega), 'sec btn-pequeno', { 'data-analise': situacao, 'aria-label': rotulo + ': ' + centro.apelido }),
      el(Menu, { rotulo: 'Mais ações de ' + centro.apelido, itens: [
        { texto: 'Abrir ficha', icone: 'ficha', href: '#/centros/' + centro.id },
        { texto: 'Histórico', icone: 'relogio', href: '#/centros/' + centro.id + '/historico' },
      ] })),
  ];
}

export function Regional({ params: { r }, ctx }) {
  const { base } = ctx.estado;
  const regional = AEE.regionalPorId(base, r);
  const periodo = doPeriodo(ctx.estado);
  const rec = AEE.recorte(base, { ...periodo, regionalId: r });
  // uma linha por centro, com as respostas em colunas
  const exportar = () => {
    const p = AEE.planilhaDeCentros({ base, centros: rec.centros, titulo: 'Regional ' + regional.nome, ano: periodo.ano });
    baixarPlanilha(p.arquivo, p.bytes);
  };
  return el(Fragmento, {},
    ctx.sessao.perfil === 'admin' && el('p', {}, link('← Regionais', '#/regionais')),
    cabecalho('Regional ' + regional.nome, 'Cadastro ' + periodo.ano + ', aberto o ano todo',
      botao('Exportar apresentação', () => abrirDialogoApresentacao(base, { ...periodo, regionalId: r })),
      botao('Baixar planilha da regional', exportar, 'cta')),
    el('section', { class: 'indicadores' }, [['Coordenação', nomeDaCoordenacao(regional.coordenador)], ['Total de respostas', String(rec.entregas.length)],
      ['Total de centros', String(rec.centros.length)], ['Análises finalizadas', String(rec.entregas.filter((e) => e.analise).length)]]
      .map(([nome, valor], i) => el('div', { key: nome, class: 'indicador vidro' }, el('span', {}, nome),
        el('strong', { style: i === 0 ? 'font-size:1.15rem' : null }, valor)))),
    tabela(['Centro', 'Situação', 'Classificação', 'Entregue em', 'Ações'], rec.centros.map((c) => linhaDoCentro(ctx, c, rec.porCentro.get(c.id))), 'Centros da regional', { cartoes: true, fixa: true }));
}
