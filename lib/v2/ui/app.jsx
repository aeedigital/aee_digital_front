'use client';
// Casca do cadastro v2: sessão, dados, rotas por "#/" (o site é estático), barra lateral e transições entre telas.
import { Component, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { AEE } from '../index.js';
import { botao, el, icone } from './h.js';
import { Contexto } from './contexto.js';
import { UiProvider, aviso, modal } from './ui.jsx';
import { guarda, gravarPendente, transicao } from './movimento.js';
import { limparMemoria } from './memoria.js';
import { TELAS } from '../telas/index.js';
import { EsqueletoDaTela, FaixaHistorico, partesDaTela } from './historico.jsx';

const MENU = {
  admin: [['Painel', '#/painel', 'painel'], ['Regionais', '#/regionais', 'regionais'], ['Centros', '#/centros', 'centros'],
    ['Relatório', '#/relatorio', 'relatorio'], ['Consulta pública', '#/consulta', 'consulta']],
  coordenador: [['Minha regional', null, 'regionais'], ['Painel', '#/painel', 'painel'],
    ['Relatório', '#/relatorio', 'relatorio'], ['Consulta pública', '#/consulta', 'consulta']],
};
const NOMES = { admin: 'Administrador', coordenador: 'Coordenador', centro: 'Centro' };

const marca = (subtitulo) => el('div', { class: 'marca' }, el('span', { class: 'marca-sinal', 'aria-hidden': 'true' }, 'AD'),
  el('span', {}, el('strong', {}, 'Aliança Digital'), el('small', {}, subtitulo)));

class LimiteDeErro extends Component {
  constructor(p) { super(p); this.state = { erro: false }; }
  static getDerivedStateFromError() { return { erro: true }; }
  componentDidCatch(e) { console.error(e); }
  render() {
    if (!this.state.erro) return this.props.children;
    return el('section', { class: 'vidro caixa-centro' }, el('h1', {}, 'Algo deu errado nesta tela'),
      el('p', {}, 'Volte ao início. Se continuar, entre de novo.'),
      botao('Voltar ao início', () => { window.location.hash = AEE.inicioDe(this.props.sessao); this.setState({ erro: false }); }, 'cta'));
  }
}

const hoje = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());

// direção do movimento na revisão: compara o passo de onde se veio com o de agora
function tipoDeTransicao(de, para) {
  const passo = (h) => {
    const m = /^#\/revisao\/[^/]+(?:\/(\w+))?$/.exec(h);
    if (!m) return null;
    return m[1] === undefined ? 0 : m[1] === 'conferencia' ? AEE.GRUPOS.length + 1 : m[1] === 'obrigado' ? AEE.GRUPOS.length + 2 : Number(m[1]);
  };
  const a = passo(de), b = passo(para);
  if (a === null || b === null || a === b) return 'tela';
  return b > a ? 'avancar' : 'voltar';
}

function Barra({ rota, sessao, ctx, aberto, alternar }) {
  const naRevisao = rota.tela === 'revisao';
  // a revisão não tem menu: a pessoa segue do começo ao fim
  const comMenu = !naRevisao && !!sessao;
  const escondido = rota.tela === 'entrada' || (!comMenu && !naRevisao);
  const secao = (typeof window === 'undefined' ? '' : window.location.hash).split('/')[1];
  useEffect(() => { document.body.className = escondido ? '' : comMenu ? 'com-lateral' : 'com-topo'; });
  const sair = () => ctx.podeSair(() => { gravarPendente(); ctx.sair(); });
  return el('header', { id: 'topo', class: (comMenu ? 'lateral' : 'topo-simples') + (aberto && comMenu ? ' aberto' : ''), hidden: escondido },
    escondido ? null : marca(naRevisao ? 'Revisão anual' : 'Cadastro anual'),
    !escondido && !comMenu ? el('div', { class: 'topo-demo' }, el('button', { type: 'button', class: 'lateral-acao', onClick: sair }, icone('trocar'), 'Sair')) : null,
    !escondido && comMenu ? el('button', { type: 'button', class: 'btn botao-menu', 'aria-expanded': String(aberto), onClick: alternar }, icone('barras'), 'Menu') : null,
    !escondido && comMenu ? el('nav', { 'aria-label': 'Principal' }, (MENU[sessao.perfil] || []).map(([nome, href, ic]) => {
      const destino = href || AEE.inicioDe(sessao);
      return el('a', { key: nome, href: destino, 'aria-current': destino.split('/')[1] === secao ? 'page' : null }, icone(ic), nome);
    })) : null,
    !escondido && comMenu ? el('div', { class: 'lateral-rodape' },
      el('button', { type: 'button', class: 'lateral-acao', onClick: sair }, icone('trocar'), 'Sair'),
      el('div', { class: 'usuario' }, el('span', { class: 'avatar', 'aria-hidden': 'true' }, NOMES[sessao.perfil].slice(0, 2).toUpperCase()),
        el('span', {}, el('strong', {}, NOMES[sessao.perfil]), el('small', {}, 'Sessão ativa')))) : null);
}

function Aplicativo() {
  const nucleo = useRef(null);
  if (!nucleo.current) {
    AEE.HOJE = hoje();
    AEE.CENTRO_DEMO = null;
    // nada fica no aparelho além do token da aba, e nenhum dado de demonstração aparece
    const estado = AEE.criarEstado(null, { vazio: true });
    let armazenamento = null;
    try { armazenamento = window.sessionStorage; } catch (_) { /* sem armazenamento da aba */ }
    const cliente = AEE.criarCliente({ apiUrl: AEE.CONFIG.apiUrl, fetchFn: (...a) => window.fetch(...a), armazenamento });
    nucleo.current = { estado, cliente, espelho: null };
  }
  const { estado, cliente } = nucleo.current;

  const [sessao, setSessao] = useState(() => nucleo.current.cliente.sessao());
  const [pronto, setPronto] = useState(() => !nucleo.current.cliente.sessao());
  const [hash, setHash] = useState(() => window.location.hash);
  const [versao, setVersao] = useState(0);
  const [menuAberto, setMenuAberto] = useState(false);
  const desenhado = useRef(null);
  const anterior = useRef(window.location.hash);
  const sessaoRef = useRef(sessao);
  sessaoRef.current = sessao;

  const bump = useCallback(() => setVersao((v) => v + 1), []);
  const redesenhar = useCallback(() => transicao(() => flushSync(bump), 'filtro'), [bump]);

  const mostrar = useCallback(() => {
    const tipo = tipoDeTransicao(anterior.current, window.location.hash);
    anterior.current = window.location.hash;
    transicao(() => flushSync(() => { setMenuAberto(false); setHash(window.location.hash); bump(); }), tipo);
  }, [bump]);

  const podeSair = useCallback((depois) => {
    if (!guarda.atual || !guarda.atual()) { depois(); return; }
    // janela de confirmação própria: descarta o que foi digitado
    modal({
      titulo: 'Há alterações não salvas',
      corpo: el('p', {}, 'Se sair agora, o que você digitou nesta tela será perdido.'),
      acoes: [{ texto: 'Continuar editando' }, { texto: 'Sair sem salvar', tipo: 'perigo', aoClicar: () => { guarda.atual = null; setTimeout(depois, 0); } }],
    });
  }, []);

  const ctx = useMemo(() => {
    const c = {
      estado, versao, redesenhar, podeSair,
      get sessao() { return sessaoRef.current; },
      ir(h) { if (window.location.hash === h) mostrar(); else window.location.hash = h; },
      substituir(h) { window.history.replaceState(null, '', h); anterior.current = h; setHash(h); },
      async entrarComSenha(usuario, senha) {
        const s = await cliente.entrar(usuario, senha);
        try { await nucleo.current.espelho.hidratar(s); } catch (e) { cliente.sair(); throw e; }
        sessaoRef.current = s;
        setSessao(s);
        c.ir(AEE.inicioDe(s));
      },
      sair() {
        cliente.sair();
        guarda.atual = null; limparMemoria(); estado.reiniciar(); sessaoRef.current = null; setSessao(null);
        c.ir('#/entrar');
      },
    };
    return c;
  }, [estado, cliente, versao, redesenhar, podeSair, mostrar]);

  // liga o espelho do servidor e restaura a sessão da aba
  useEffect(() => {
    nucleo.current.espelho = AEE.ligarApi(estado, cliente, { aviso, aoRefazer: redesenhar, aoProgresso: bump });
    cliente.aoExpirar(() => {
      limparMemoria(); estado.reiniciar(); sessaoRef.current = null; setSessao(null);
      aviso('Sua sessão terminou. Entre de novo.');
      window.location.hash = '#/entrar';
      bump();
    });
    const s = cliente.sessao();
    if (s) {
      nucleo.current.espelho.hidratar(s).then(() => { setPronto(true); bump(); },
        () => { cliente.sair(); sessaoRef.current = null; setSessao(null); setPronto(true); bump(); });
    }
  }, [estado, cliente, redesenhar, bump]);

  useEffect(() => {
    const aoMudarHash = () => {
      // sair de um formulário com alterações pede confirmação antes
      if (guarda.atual && guarda.atual() && window.location.hash !== desenhado.current) {
        const destino = window.location.hash;
        window.history.replaceState(null, '', desenhado.current || '#/');
        podeSair(() => ctx.ir(destino));
        return;
      }
      if (window.location.hash !== desenhado.current) mostrar();
    };
    const antesDeSair = (e) => { gravarPendente(); if (guarda.atual && guarda.atual()) { e.preventDefault(); e.returnValue = ''; } };
    window.addEventListener('hashchange', aoMudarHash);
    window.addEventListener('beforeunload', antesDeSair);
    return () => { window.removeEventListener('hashchange', aoMudarHash); window.removeEventListener('beforeunload', antesDeSair); };
  }, [ctx, mostrar, podeSair]);

  const rota = pronto ? AEE.resolverRota(hash, sessao, estado.base) : null;

  useEffect(() => {
    if (!rota) return;
    gravarPendente();
    if (rota.redirecionar) { ctx.substituir(rota.redirecionar); return; }
    const mudou = desenhado.current !== hash;
    desenhado.current = hash;
    guarda.atual = mudou ? null : guarda.atual;
    document.querySelectorAll('dialog:not([data-persistir])').forEach((d) => { if (mudou) d.remove(); });
    if (mudou) window.scrollTo({ top: 0, behavior: 'instant' });
    const h1 = document.querySelector('#conteudo h1');
    document.title = (h1 ? h1.textContent + ' · ' : '') + 'Aliança Digital';
  });

  // lazy: o histórico só começa a chegar quando a tela aberta depende dele; a regional que está na tela vem primeiro
  const partes = rota && !rota.redirecionar && sessao && sessao.perfil !== 'centro' ? partesDaTela(rota, estado.base) : null;
  useEffect(() => {
    if (partes && nucleo.current.espelho) nucleo.current.espelho.carregarHistorico(partes);
  });
  const esperando = partes !== null && !AEE.historicoPronto(estado, partes.length ? partes : undefined);

  const corpo = !rota || rota.redirecionar ? null : esperando ? el(EsqueletoDaTela) : el(TELAS[rota.tela] || TELAS.naoEncontrado, { params: rota.params, ctx, key: hash });
  return el(Contexto.Provider, { value: ctx },
    el('a', { class: 'pular', href: '#conteudo', onClick: (e) => { e.preventDefault(); document.getElementById('conteudo').focus(); } }, 'Ir para o conteúdo'),
    rota && !rota.redirecionar ? el(Barra, { rota, sessao, ctx, aberto: menuAberto, alternar: () => setMenuAberto((a) => !a) }) : el('header', { id: 'topo', hidden: true }),
    el('main', { id: 'conteudo', tabIndex: -1, class: rota && !rota.redirecionar ? 'tela-' + rota.tela + ' animar' : '' },
      partes !== null ? el(FaixaHistorico, { estado, tentarDeNovo: () => nucleo.current.espelho.tentarDeNovo() }) : null,
      !pronto ? el('p', { class: 'sub', role: 'status' }, 'Carregando…') : el(LimiteDeErro, { sessao, key: hash }, corpo)));
}

export default function CadastroV2() {
  if (!AEE.modoApi) {
    return el('main', { id: 'conteudo' }, el('section', { class: 'vidro caixa-centro' }, el('h1', {}, 'Cadastro anual indisponível'),
      el('p', {}, 'O endereço da API não está configurado neste ambiente (NEXT_PUBLIC_API_URL).')));
  }
  return el(UiProvider, {}, el(Aplicativo));
}
