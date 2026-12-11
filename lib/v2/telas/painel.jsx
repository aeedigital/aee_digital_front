'use client';
import { createRef, useEffect, useState } from 'react';
import { AEE } from '../aee.js';
import { alternador, botao, botaoIcone, cabecalho, campoRotulado, el, Fragmento, icone, link, tabela } from '../ui/h.js';
import { Grafico, Minigrafico } from '../ui/graficos.jsx';
import { baixarPlanilha, modal } from '../ui/ui.jsx';
import { transicao } from '../ui/movimento.js';
import { useMemoria } from '../ui/memoria.js';
import { abrirDialogoApresentacao } from './apresentacao-dialogo.jsx';

// [id, nome, quadros e largura de cada um]
const ABAS = [
  ['adesao', 'Adesão', { pendencias: 12, porDia: 8, respostas: 4, progresso: 6, composicao: 6 }],
  ['trabalhos', 'Trabalhos e avaliação', { trabalhos: 6, outros: 6, acessibilidade: 6, avaliacoes: 6 }],
];
const POR_REGIONAL = new Set(['progresso', 'composicao']);
// o coordenador vê só a própria regional: gráficos que comparam regionais não fazem sentido
const DO_COORDENADOR = { adesao: { pendencias: 12, porDia: 8, respostas: 4 } };
// quadros de composição valem pela situação de hoje, mesmo sem entregas
const SEM_ENTREGA_OK = new Set(['composicao', 'respostas', 'progresso', 'pendencias']);
const DESTAQUES = ['concluidas', 'pendentes', 'percentual'];
const ICONES = { concluidas: 'ficha', pendentes: 'relogio', percentual: 'composicao' };

function MensagemDeErro({ ouvinte }) {
  const [texto, setTexto] = useState('');
  useEffect(() => { ouvinte.definir = setTexto; }, [ouvinte]);
  return el('p', { class: 'erro', role: 'alert' }, texto);
}

function alterarPeriodo(ctx, aplicar) {
  const { estado } = ctx;
  const de = createRef(), ate = createRef(), erro = { definir: () => {} };
  const aberto = estado.base.periodos[estado.base.periodos.length - 1];
  modal({
    titulo: 'Alterar período do cadastro',
    corpo: [
      el('p', { key: 'a', class: 'ajuda' }, 'Este período filtra o que aparece nesta tela.'),
      campoRotulado('Data inicial', el('input', { key: 'd', ref: de, type: 'date', value: estado.periodoTela.de })),
      campoRotulado('Data final', el('input', { key: 'f', ref: ate, type: 'date', value: estado.periodoTela.ate })),
      el(MensagemDeErro, { key: 'e', ouvinte: erro }),
    ],
    acoes: [
      { texto: 'Cancelar' },
      { texto: 'Voltar ao período ' + aberto.ano, aoClicar: () => aplicar({ de: aberto.de, ate: aberto.ate }) },
      {
        texto: 'Salvar período', tipo: 'cta',
        aoClicar: () => {
          if (!de.current.value || !ate.current.value) { erro.definir('Informe as duas datas.'); return false; }
          if (ate.current.value < de.current.value) { erro.definir('A data final não pode ser antes da inicial.'); return false; }
          aplicar({ de: de.current.value, ate: ate.current.value });
          return true;
        },
      },
    ],
  });
}

export function Painel({ ctx }) {
  const { estado } = ctx;
  const { base } = estado;
  const coordenador = ctx.sessao.perfil === 'coordenador';
  const [regionalId, setRegionalId] = useMemoria('painel.regional', '', { animar: true });
  const [aba, setAba] = useMemoria('painel.aba', 'adesao', { animar: true });
  const [ordemComposicao, setOrdem] = useMemoria('painel.ordem', 'tamanho', { animar: true });

  const daRegional = coordenador ? ctx.sessao.regionalId : regionalId;
  const filtro = { ...estado.periodoTela, regionalId: daRegional || null };
  const nomeRegional = daRegional ? AEE.regionalPorId(base, daRegional).nome : null;
  const quadrosVisiveis = AEE.QUADROS.filter((q) => !coordenador || !POR_REGIONAL.has(q.id));
  const periodoTexto = AEE.dataBR(filtro.de) + ' até ' + AEE.dataBR(filtro.ate);
  const aplicarPeriodo = (p) => { estado.periodoTela = p; estado.salvar(); ctx.redesenhar(); };
  const baixar = (quadro, resultado) => {
    const p = AEE.planilhaDoQuadro(quadro.titulo, filtro, nomeRegional, resultado);
    baixarPlanilha(p.arquivo, p.bytes);
  };
  const indicadores = AEE.indicadores(base, filtro, AEE.HOJE);
  // clicar em uma regional no gráfico abre os centros dela
  const hrefDaRegional = (nome) => { const r = base.regionais.find((x) => x.nome === nome); return r ? '#/regionais/' + r.id : null; };
  const exportarTudo = () => {
    const resumo = {
      colunas: ['Indicador', 'No período', 'Mesmo período um ano antes'],
      linhas: indicadores.map((i) => [i.rotulo, i.valor, i.anterior === null ? '' : i.anterior]),
    };
    const abas = [AEE.abaDoQuadro('Indicadores', filtro, nomeRegional, resumo),
      ...quadrosVisiveis.map((q) => AEE.abaDoQuadro(q.titulo, filtro, nomeRegional, q.calcular(base, filtro)))];
    baixarPlanilha((coordenador ? 'painel-regional-' + AEE.slug(nomeRegional) : 'painel-alianca') + '_' + filtro.de + '_a_' + filtro.ate + '.xlsx', AEE.criarXlsx(abas));
  };

  const atual = base.periodos.find((p) => p.de === filtro.de && p.ate === filtro.ate);
  const seletorPeriodo = el('div', { class: 'segmentos', role: 'group', 'aria-label': 'Período do cadastro' },
    base.periodos.map((p) => el('button', {
      key: p.ano, type: 'button', 'aria-pressed': String(atual === p), onClick: () => aplicarPeriodo({ de: p.de, ate: p.ate }),
    }, String(p.ano))),
    el('button', { type: 'button', 'aria-pressed': String(!atual), onClick: () => alterarPeriodo(ctx, aplicarPeriodo) }, 'Personalizado'));
  const seletorRegional = el('select', {
    class: 'seletor', 'aria-label': 'Regional', value: regionalId, onChange: (e) => setRegionalId(e.target.value),
  }, el('option', { value: '' }, 'Todas as regionais'), base.regionais.map((r) => el('option', { key: r.id, value: r.id }, r.nome)));

  // o quadro cresce até a janela e, ao fechar, encolhe de volta para o quadro de origem
  const abrirQuadro = (quadro, resultado, cartao) => {
    let janela = null;
    const nomear = (no, sim) => { if (no) no.style.viewTransitionName = sim ? 'quadro-ampliado' : ''; };
    const montar = () => modal({
      titulo: quadro.titulo, largo: true,
      aoFechar: (remover) => {
        nomear(janela, true);
        transicao(() => { nomear(janela, false); remover(); nomear(cartao, true); }, 'expandir').then(() => nomear(cartao, false));
      },
      corpo: [
        el('p', { key: 'p', class: 'sub' }, periodoTexto + ' · ' + (nomeRegional || 'Todas as regionais')),
        el('div', { key: 'g', class: 'animar' }, el(Grafico, { quadro, resultado, expandido: true, ordem: ordemComposicao, hrefDe: POR_REGIONAL.has(quadro.id) ? hrefDaRegional : null })),
        el('div', { key: 't' }, tabela(resultado.colunas, resultado.linhas, 'Dados de ' + quadro.titulo)),
      ],
      acoes: [{ texto: 'Baixar planilha', tipo: 'cta', aoClicar: () => { baixar(quadro, resultado); return false; } }],
    });
    nomear(cartao, true);
    transicao(() => {
      nomear(cartao, false);
      janela = montar().elemento;
      if (document.startViewTransition) janela.classList.add('sem-entrada');
      nomear(janela, true);
    }, 'expandir').then(() => nomear(janela, false));
  };

  // evolução acumulada de cada indicador: o minigráfico do card resume o mesmo que o gráfico ampliado mostra
  const evolucoes = {};
  const evolucaoDe = (id) => evolucoes[id] || (evolucoes[id] = AEE.evolucao(base, filtro, AEE.HOJE, id));
  const mostrar = (i) => i.valor.toLocaleString('pt-BR') + (i.id === 'percentual' ? '%' : '');
  const cartaoIndicador = (i) => {
    const dif = i.anterior === null ? null : i.valor - i.anterior;
    // em pendências, cair é bom
    const bom = dif !== null && (i.id === 'pendentes' ? dif < 0 : dif > 0);
    const abrir = (cartao) => {
      const resultado = evolucaoDe(i.id);
      abrirQuadro({ id: 'evolucao-' + i.id, titulo: resultado.titulo, grafico: 'linha' }, resultado, cartao);
    };
    const ev = evolucaoDe(i.id);
    return el('div', {
      key: i.id, class: 'indicador cartao indicador-clicavel', role: 'button', tabindex: '0',
      title: 'Ver a evolução dia a dia, comparada ao ano anterior', 'aria-label': i.rotulo + ': ver a evolução dia a dia, comparada ao ano anterior',
      onClick: (e) => abrir(e.currentTarget),
      onKeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); abrir(e.currentTarget); } },
    },
    el('span', { class: 'indicador-icone indicador-icone-' + i.id, 'aria-hidden': 'true' }, icone(ICONES[i.id] || 'painel')),
    el('div', { class: 'linha-entre' }, el('span', {}, i.rotulo),
      dif === null || dif === 0 ? null : el('em', { class: 'delta ' + (bom ? 'delta-bom' : 'delta-ruim') },
        icone(dif > 0 ? 'subir' : 'descer'), (dif > 0 ? '+' : '') + dif.toLocaleString('pt-BR'))),
    el('strong', {}, mostrar(i)),
    el('div', { class: 'linha-entre' },
      el('small', {}, i.anterior === null ? 'Sem período anterior' : 'Até ' + AEE.dataBR(i.comparadoAte) + ': ' + i.anterior.toLocaleString('pt-BR') + (i.id === 'percentual' ? '%' : '')),
      ev.series[0].pontos.length > 1 ? el(Minigrafico, { valores: ev.series[0].pontos.map((p) => p.valor), anteriores: ev.series[1] && ev.series[1].pontos.map((p) => p.valor) }) : null));
  };

  const larguras = (coordenador && DO_COORDENADOR[aba]) || ABAS.find((a) => a[0] === aba)[2];
  // coordenador: os próprios centros que ainda não responderam, com atalho para a ficha
  const centrosSemResposta = () => {
    const rec = AEE.recorte(base, filtro);
    return rec.centros.filter((c) => !rec.porCentro.has(c.id)).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  };
  const numerosDe = (falta, analise) => el('div', { class: 'numeros' }, [falta, analise].map((p, k) => el('div', { key: k }, el('strong', {}, p.valor.toLocaleString('pt-BR')), el('span', {}, p.rotulo))));
  const pendencias = (resultado) => {
    const [falta, analise] = resultado.series[0].pontos;
    if (coordenador) {
      const faltam = centrosSemResposta();
      return el('div', { class: 'resumo-pendencias' }, numerosDe(falta, analise),
        el('div', {}, el('h3', {}, faltam.length ? 'Centros sem responder' : 'Todos os centros responderam'),
          el('ul', {}, faltam.slice(0, 6).map((c) => el('li', { key: c.id }, el('a', { href: '#/centros/' + c.id }, el('span', {}, c.apelido), el('strong', {}, 'Abrir ficha'))))),
          faltam.length > 6 ? el('p', {}, link('Ver os ' + faltam.length + ' na lista da regional', '#/regionais/' + daRegional)) : null));
    }
    const regionais = resultado.series[1].pontos.slice(0, 5);
    return el('div', { class: 'resumo-pendencias' }, numerosDe(falta, analise),
      el('div', {}, el('h3', {}, regionais.length ? 'Regionais com mais centros sem responder' : 'Todos os centros responderam'),
        el('ul', {}, regionais.map((p) => el('li', { key: p.rotulo }, el('a', { href: hrefDaRegional(p.rotulo) }, el('span', {}, p.rotulo), el('strong', {}, p.valor + ' sem responder')))))));
  };
  const cartaoDoQuadro = (id) => {
    const quadro = AEE.QUADROS.find((q) => q.id === id);
    const resultado = quadro.calcular(base, filtro);
    const semEntregas = indicadores.find((i) => i.id === 'concluidas').valor === 0 && !SEM_ENTREGA_OK.has(id);
    let corpo;
    if (semEntregas) corpo = el('p', { class: 'sem-dados' }, 'Sem entregas no período');
    else if (id === 'pendencias') corpo = pendencias(resultado);
    else corpo = el(Grafico, { quadro, resultado, ordem: ordemComposicao, hrefDe: POR_REGIONAL.has(id) ? hrefDaRegional : null });
    return el('section', { key: id, class: 'quadro cartao col-' + larguras[id] },
      el('header', {}, el('h2', {}, quadro.titulo), el('div', { class: 'acoes' },
        id === 'composicao' ? alternador('Ordem das regionais', [['tamanho', 'Por tamanho'], ['az', 'A–Z']], ordemComposicao, setOrdem, true) : null,
        botaoIcone('expandir', 'Expandir ' + quadro.titulo, (e) => abrirQuadro(quadro, resultado, e.currentTarget.closest('.quadro'))),
        botaoIcone('baixar', 'Baixar planilha de ' + quadro.titulo, () => baixar(quadro, resultado)))),
      el('div', { class: 'corpo' }, corpo));
  };

  // a chave refaz os gráficos quando o filtro muda, para a animação de entrada rodar de novo
  const chave = [filtro.de, filtro.ate, daRegional, aba, ordemComposicao].join('|');
  return el(Fragmento, {},
    cabecalho(coordenador ? 'Painel da regional' : 'Painel', (coordenador ? 'Regional ' + nomeRegional : 'Aliança Espírita Evangélica') + ' · ' + periodoTexto,
      coordenador ? link('Centros da regional', '#/regionais/' + daRegional, 'btn') : link('Composição das regionais', '#/composicao', 'btn'),
      botao('Exportar apresentação', () => abrirDialogoApresentacao(base, filtro)),
      botao('Exportar tudo', exportarTudo, 'cta')),
    el('section', { class: 'barra-periodo', 'aria-label': 'Filtros' }, seletorPeriodo, coordenador ? null : seletorRegional,
      el('button', { type: 'button', class: 'btn', onClick: () => alterarPeriodo(ctx, aplicarPeriodo) }, icone('calendario'), 'Alterar período')),
    el('section', { key: 'i' + chave, class: 'indicadores indicadores-destaque', 'aria-label': 'Indicadores' },
      indicadores.filter((i) => DESTAQUES.includes(i.id)).map(cartaoIndicador)),
    el('dl', { class: 'faixa-dados cartao', 'aria-label': 'Situação de hoje' },
      indicadores.filter((i) => !DESTAQUES.includes(i.id)).map((i) => el('div', { key: i.id }, el('dt', {}, i.rotulo), el('dd', {}, mostrar(i)))),
      el('div', { class: 'faixa-nota' }, 'Situação de hoje')),
    el('div', { class: 'abas', role: 'group', 'aria-label': 'Assuntos do painel' }, ABAS.map(([id, nome]) => el('button', {
      key: id, type: 'button', 'aria-pressed': String(aba === id), onClick: () => setAba(id),
    }, nome))),
    el('div', { key: 'g' + chave, class: 'grade-painel' }, Object.keys(larguras).map(cartaoDoQuadro)));
}
