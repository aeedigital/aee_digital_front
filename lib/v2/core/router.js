import { AEE } from '../aee.js';
  const NAO = { tela: 'naoEncontrado', params: {} };

  function interpretar(partes, base) {
    const [a, b, c, d, ...resto] = partes;
    if (resto.length) return NAO;
    const n = partes.length;
    const centro = (id) => base.centros.find((x) => x.id === id);
    const regional = (id) => base.regionais.find((x) => x.id === id);
    const t = (tela, params = {}) => ({ tela, params });
    switch (a) {
      case 'entrar': return n === 1 ? t('entrada') : NAO;
      case 'acesso': return n === 1 ? t('semAcesso') : n === 2 && /^[A-Za-z0-9_-]{1,64}$/.test(b) ? t('acesso', { token: b }) : NAO;
      case 'painel': return n === 1 ? t('painel') : NAO;
      case 'composicao': return n === 1 ? t('composicao') : NAO;
      case 'relatorio': return n === 1 ? t('relatorio') : NAO;
      case 'regionais':
        if (n === 1) return t('regionais');
        if (!regional(b)) return NAO;
        if (n === 2) return t('regional', { r: b });
        return n === 3 && c === 'logins' ? t('logins', { r: b }) : NAO;
      case 'centros':
        if (n === 1) return t('centros');
        if (!centro(b)) return NAO;
        if (n === 2) return t('ficha', { c: b });
        if (n === 3 && c === 'historico') return t('historico', { c: b });
        return n === 4 && c === 'topico' && AEE.topico(d) ? t('topico', { c: b, t: d }) : NAO;
      case 'consulta':
        if (n === 1) return t('consulta');
        if (!regional(b)) return NAO;
        if (n === 2) return t('consultaRegional', { r: b });
        return n === 3 && centro(c) && centro(c).regionalId === b ? t('consultaCentro', { r: b, c }) : NAO;
      case 'revisao':
        return (n === 2 || n === 3) && centro(b) ? t('revisao', { c: b, passo: c }) : NAO;
      default: return NAO;
    }
  }

  AEE.inicioDe = function (sessao) {
    if (!sessao) return '#/entrar';
    if (sessao.perfil === 'centro') return '#/revisao/' + sessao.centroId;
    if (sessao.perfil === 'coordenador') return '#/regionais/' + sessao.regionalId;
    return '#/painel';
  };

  AEE.resolverRota = function (hash, sessao, base) {
    const partes = String(hash || '').replace(/^#\/?/, '').split('/').filter(Boolean);
    if (!partes.length) return { redirecionar: AEE.inicioDe(sessao) };
    const rota = interpretar(partes, base);
    if (AEE.modoApi && ['acesso', 'semAcesso', 'logins'].includes(rota.tela)) return { redirecionar: AEE.inicioDe(sessao) };
    if (['entrada', 'naoEncontrado', 'acesso', 'semAcesso'].includes(rota.tela)) return rota;
    // sem sessão, a revisão só abre pelo link individual (a página de acesso cria a sessão do centro)
    if (!sessao) {
      if (rota.tela === 'revisao') return !AEE.modoApi && rota.params.c === AEE.CENTRO_DEMO ? rota : { redirecionar: '#/acesso' };
      return { redirecionar: '#/entrar' };
    }
    const casa = { redirecionar: AEE.inicioDe(sessao) };
    if (sessao.perfil === 'centro') return rota.tela === 'revisao' && rota.params.c === sessao.centroId ? rota : casa;
    if (sessao.perfil === 'coordenador') {
      const daMinha = (id) => base.centros.find((x) => x.id === id).regionalId === sessao.regionalId;
      if (['painel', 'relatorio', 'consulta', 'consultaRegional', 'consultaCentro', 'revisao'].includes(rota.tela)) return rota;
      if (['regional', 'logins'].includes(rota.tela)) return rota.params.r === sessao.regionalId ? rota : casa;
      if (['ficha', 'historico', 'topico'].includes(rota.tela)) {
        if (!daMinha(rota.params.c)) return casa;
        return rota.tela === 'topico' ? { redirecionar: '#/centros/' + rota.params.c } : rota;
      }
      return casa;
    }
    return rota;
  };
