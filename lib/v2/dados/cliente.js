import { AEE } from '../aee.js';

  // Cliente HTTP da API. Guarda a sessão só na aba (sessionStorage): sem senha, só o token que expira.
  const CHAVE = 'aee-sessao-api';

  class ErroApi extends Error {
    constructor(status, mensagem, corpo) {
      super(mensagem);
      this.status = status;
      this.corpo = corpo;
    }
  }

  const mensagemDe = (corpo, status) => {
    const m = corpo && (typeof corpo.message === 'string' ? corpo.message : corpo.message && corpo.message.message);
    return (Array.isArray(m) ? m.join('; ') : m) || ({ 401: 'Sessão expirada. Entre de novo.', 403: 'Sem permissão para esta operação.', 429: 'Muitas tentativas. Aguarde alguns minutos.' })[status] || 'Não foi possível concluir. Tente de novo.';
  };

  // login da API -> sessão do protótipo (as telas conhecem admin, coordenador e centro)
  function sessaoDoLogin(r) {
    const base = { papel: r.perfil, ate: String(r.expiraEm).slice(0, 10), passId: r.passId };
    if (r.perfil === 'presidente') return { ...base, perfil: 'centro', centroId: r.escopo };
    if (r.perfil === 'coord_regional') return { ...base, perfil: 'coordenador', regionalId: r.escopo };
    return { ...base, perfil: 'admin' };
  }

  AEE.criarCliente = function ({ apiUrl, fetchFn, armazenamento, agora = () => Date.now() }) {
    const url = String(apiUrl || '').replace(/\/+$/, '');
    let aoExpirar = () => {};
    let guardado = null;

    const ler = () => {
      if (guardado) return guardado;
      try { guardado = JSON.parse(armazenamento && armazenamento.getItem(CHAVE)); } catch (_) { guardado = null; }
      return guardado;
    };
    const gravar = (s) => {
      guardado = s;
      try { if (s) armazenamento.setItem(CHAVE, JSON.stringify(s)); else armazenamento.removeItem(CHAVE); } catch (_) { /* segue na memória */ }
    };

    function sessao() {
      const s = ler();
      if (!s || !s.token || Date.parse(s.expiraEm) <= agora()) { if (s) gravar(null); return null; }
      return sessaoDoLogin(s);
    }

    async function chamar(metodo, caminho, corpo) {
      const s = ler();
      const cabecalhos = { Accept: 'application/json' };
      if (corpo !== undefined) cabecalhos['Content-Type'] = 'application/json';
      if (s && s.token) cabecalhos.Authorization = 'Bearer ' + s.token;
      let r;
      try {
        r = await fetchFn(url + caminho, { method: metodo, headers: cabecalhos, body: corpo === undefined ? undefined : JSON.stringify(corpo) });
      } catch (_) {
        throw new ErroApi(0, 'Sem conexão com o servidor. Verifique a internet e tente de novo.');
      }
      const texto = await r.text();
      let dados = null;
      try { dados = texto ? JSON.parse(texto) : null; } catch (_) { dados = null; }
      if (!r.ok) {
        if (r.status === 401 && caminho !== '/auth/login') { gravar(null); aoExpirar(); }
        throw new ErroApi(r.status, mensagemDe(dados, r.status), dados);
      }
      return dados;
    }

    async function entrar(usuario, senha) {
      const r = await chamar('POST', '/auth/login', { usuario, senha });
      gravar(r);
      return sessaoDoLogin(r);
    }

    return { chamar, entrar, sessao, sair: () => gravar(null), aoExpirar: (f) => { aoExpirar = f; } };
  };
  AEE.ErroApi = ErroApi;
