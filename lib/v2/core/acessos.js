import { AEE } from '../aee.js';
const g = globalThis;

  // centro aberto sem link, para quem só quer ver a demonstração
  AEE.CENTRO_DEMO = 'c001';
  const DIAS_DO_LINK = 7;
  const DIAS_DO_ACESSO = 30;

  AEE.somarDias = (iso, n) => new Date(Date.parse(iso + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);

  // ---------- SHA-256 (o servidor real guardaria só isto, nunca o código) ----------
  const K = [
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3,
    0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13,
    0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208,
    0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
  ];
  AEE.sha256 = function (texto) {
    const bytes = Array.from(new TextEncoder().encode(String(texto)));
    const bits = bytes.length * 8;
    bytes.push(0x80);
    while (bytes.length % 64 !== 56) bytes.push(0);
    for (let i = 7; i >= 0; i--) bytes.push(i >= 4 ? 0 : (bits >>> (i * 8)) & 255);
    const h = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
    const rot = (x, n) => (x >>> n) | (x << (32 - n));
    for (let i = 0; i < bytes.length; i += 64) {
      const w = new Array(64);
      for (let t = 0; t < 16; t++) w[t] = (bytes[i + t * 4] << 24) | (bytes[i + t * 4 + 1] << 16) | (bytes[i + t * 4 + 2] << 8) | bytes[i + t * 4 + 3];
      for (let t = 16; t < 64; t++) {
        const s0 = rot(w[t - 15], 7) ^ rot(w[t - 15], 18) ^ (w[t - 15] >>> 3);
        const s1 = rot(w[t - 2], 17) ^ rot(w[t - 2], 19) ^ (w[t - 2] >>> 10);
        w[t] = (w[t - 16] + s0 + w[t - 7] + s1) | 0;
      }
      let [a, b, c, d, e, f, gg, hh] = h;
      for (let t = 0; t < 64; t++) {
        const t1 = (hh + (rot(e, 6) ^ rot(e, 11) ^ rot(e, 25)) + ((e & f) ^ (~e & gg)) + K[t] + w[t]) | 0;
        const t2 = ((rot(a, 2) ^ rot(a, 13) ^ rot(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) | 0;
        hh = gg; gg = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
      }
      [a, b, c, d, e, f, gg, hh].forEach((v, k) => { h[k] = (h[k] + v) | 0; });
    }
    return h.map((v) => (v >>> 0).toString(16).padStart(8, '0')).join('');
  };

  // 32 bytes aleatórios em base64url: 43 caracteres impossíveis de adivinhar
  AEE.novoToken = function (aleatorio = (n) => g.crypto.getRandomValues(new Uint8Array(n))) {
    const bytes = aleatorio(32);
    return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  };
  const FORMATO = /^[A-Za-z0-9_-]{43}$/;

  const registros = (estado) => estado.acessos;
  const localizar = (estado, token) => (typeof token === 'string' && FORMATO.test(token)
    ? registros(estado).find((r) => r.hash === AEE.sha256(token)) : undefined);

  // relógio da demonstração: só afeta os links, para mostrar a validade vencendo
  const hoje = (estado) => AEE.somarDias(AEE.HOJE, estado.dias || 0);

  function situacaoDe(r, agora) {
    if (r.revogadoEm) return 'revogado';
    if (r.abertoEm) return 'usado';
    if (agora > r.validoAte) return 'expirado';
    return 'valido';
  }

  function gerar(estado, centroId, quem, agora = hoje(estado)) {
    if (!AEE.centroPorId(estado.base, centroId)) return null;
    // só o link mais recente vale
    for (const r of registros(estado)) if (r.centroId === centroId && !r.revogadoEm) r.revogadoEm = agora;
    const token = AEE.novoToken();
    const registro = {
      id: 'a' + (registros(estado).length + 1), centroId, hash: AEE.sha256(token), geradoPor: String(quem), geradoEm: agora,
      validoAte: AEE.somarDias(agora, DIAS_DO_LINK), abertoEm: null, acessoAte: null, revogadoEm: null,
    };
    registros(estado).push(registro);
    estado.salvar();
    return { token, registro };
  }

  // abrir a página do link não gasta o código: o WhatsApp também abre links para montar a prévia
  function consultar(estado, token, agora = hoje(estado)) {
    const r = localizar(estado, token);
    if (!r) return { situacao: 'invalido' };
    const situacao = situacaoDe(r, agora);
    return { situacao, centro: AEE.centroPorId(estado.base, r.centroId), registro: r };
  }

  // só o clique em "Continuar" gasta o link e libera o aparelho
  function consumir(estado, token, agora = hoje(estado)) {
    const c = consultar(estado, token, agora);
    if (c.situacao !== 'valido') return { ok: false, situacao: c.situacao };
    c.registro.abertoEm = agora;
    c.registro.acessoAte = AEE.somarDias(agora, DIAS_DO_ACESSO);
    estado.salvar();
    return { ok: true, sessao: { perfil: 'centro', centroId: c.registro.centroId, ate: c.registro.acessoAte, origem: 'link' } };
  }

  const sessaoValida = (sessao, agora) => !!sessao && (!sessao.ate || sessao.ate >= agora);

  function estadoDoCentro(estado, centroId, agora = hoje(estado)) {
    const ultimo = registros(estado).filter((r) => r.centroId === centroId).pop();
    if (!ultimo) return { codigo: 'sem', rotulo: 'Sem link', tom: 'neutro' };
    if (ultimo.abertoEm) {
      return agora > ultimo.acessoAte
        ? { codigo: 'acessoExpirado', rotulo: 'Acesso expirado', tom: 'alerta', registro: ultimo }
        : { codigo: 'aberto', rotulo: 'Aberto em ' + AEE.dataBR(ultimo.abertoEm), tom: 'bom', registro: ultimo };
    }
    return agora > ultimo.validoAte
      ? { codigo: 'expirado', rotulo: 'Link expirado', tom: 'ruim', registro: ultimo }
      : { codigo: 'aguardando', rotulo: 'Aguardando abertura', tom: 'alerta', registro: ultimo };
  }

  const ROTULO = { valido: 'Aguardando abertura', usado: 'Aberto', expirado: 'Expirado', revogado: 'Substituído' };
  function historico(estado, centroId, agora = hoje(estado)) {
    return registros(estado).filter((r) => r.centroId === centroId).slice().reverse()
      .map((r) => ({ ...r, situacao: ROTULO[situacaoDe(r, agora)] }));
  }

  function avancar(estado, dias) {
    estado.dias = Math.max(0, (estado.dias || 0) + dias);
    estado.salvar();
  }

  AEE.acessos = { gerar, consultar, consumir, sessaoValida, estadoDoCentro, historico, avancar, hoje, DIAS_DO_LINK, DIAS_DO_ACESSO };
