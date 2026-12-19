import { AEE } from '../aee.js';

  // Modo API. As telas continuam usando a mesma lógica local (AEE.revisao.*), que responde na hora;
  // cada operação que muda dados é repetida no servidor, em fila, e o servidor valida de novo.
  // Se o servidor recusar, o estado local é refeito a partir do servidor e a pessoa é avisada.
  // true quando as partes pedidas (ou todas) do histórico já chegaram; sem histórico a buscar, sempre true
  AEE.historicoPronto = function (estado, partes) {
    const h = estado.historico;
    if (!h) return true;
    return (partes || h.partes).every((p) => !h.partes.includes(p) || h.feitas.has(p));
  };

  AEE.ligarApi = function (estado, cliente, { aviso = () => {}, aoRefazer = () => {}, aoProgresso = () => {} } = {}) {
    let fila = Promise.resolve();
    const ultimaDigitacao = new Map(); // junta digitações seguidas da mesma etapa em uma chamada
    let sessaoAtual = null;

    async function hidratar(sessao) {
      sessaoAtual = sessao || sessaoAtual;
      const s = sessaoAtual;
      if (!s) return;
      const { base } = estado;
      if (s.perfil === 'centro') {
        const r = await cliente.chamar('GET', '/v2/centros/' + s.centroId + '/revisao');
        const c = r.contexto;
        base.centros = [c.centro];
        base.regionais = c.regionais;
        base.periodos = c.periodos;
        base.entregas = c.entregas;
        base.alteracoes = [];
        estado.rascunhos = r.situacao === 'aberta' ? { [s.centroId]: r.rascunho } : {};
        return;
      }
      // a base vem leve; o histórico do formulário antigo chega depois, uma regional por vez (carregarHistorico).
      // Servidor sem a rota nova (404) devolve tudo de uma vez em /v2/dados.
      let d;
      try { d = await cliente.chamar('GET', '/v2/dados/base'); } catch (e) {
        if (!e || e.status !== 404) throw e;
        d = await cliente.chamar('GET', '/v2/dados');
      }
      base.centros = d.centros;
      base.regionais = d.regionais;
      base.periodos = d.periodos;
      base.entregas = d.entregas;
      base.alteracoes = d.alteracoes || [];
      estado.rascunhos = {};
      estado.historico = { partes: Array.isArray(d.partes) ? d.partes : [], feitas: new Set(), falhas: new Set(), carregando: false };
      if (base.periodos.length) {
        const p = base.periodos[base.periodos.length - 1];
        estado.periodoTela = { de: p.de, ate: p.ate };
      }
    }

    // ---- histórico em partes (lazy): só busca quando uma tela precisa, a regional aberta passa na frente ----
    const SIMULTANEAS = 3;
    const emVoo = new Set();
    let prioridade = [];
    let aviso_pendente = null;

    // a situação do centro é a da última análise finalizada; o histórico antigo pode trazer análises
    function mesclar(entregas) {
      const { base } = estado;
      const tem = new Set(base.entregas.map((e) => e.centroId + ':' + e.ano));
      for (const e of entregas) if (!tem.has(e.centroId + ':' + e.ano)) { base.entregas.push(e); tem.add(e.centroId + ':' + e.ano); }
      const ultima = new Map();
      for (const e of base.entregas) {
        if (!e.analise) continue;
        const u = ultima.get(e.centroId);
        if (!u || e.ano > u.ano) ultima.set(e.centroId, e);
      }
      for (const c of base.centros) if (ultima.has(c.id)) c.status = ultima.get(c.id).analise.situacao;
    }

    // junta várias chegadas seguidas em um redesenho só
    function avisarProgresso() {
      if (aviso_pendente) return;
      aviso_pendente = setTimeout(() => { aviso_pendente = null; aoProgresso(); }, 150);
    }

    function proxima(h) {
      const ordem = [...prioridade, ...h.partes];
      return ordem.find((p) => h.partes.includes(p) && !h.feitas.has(p) && !h.falhas.has(p) && !emVoo.has(p));
    }

    async function buscar(h, parte) {
      emVoo.add(parte);
      try {
        const r = await cliente.chamar('GET', '/v2/dados/legado?parte=' + encodeURIComponent(parte));
        if (estado.historico === h) { mesclar(r.entregas || []); h.feitas.add(parte); }
      } catch (e) {
        if (estado.historico === h && !(e && e.status === 401)) h.falhas.add(parte);
      } finally {
        emVoo.delete(parte);
      }
      bombear();
      avisarProgresso();
    }

    function bombear() {
      const h = estado.historico;
      if (!h || !sessaoAtual || sessaoAtual.perfil === 'centro') return;
      for (let p = proxima(h); p !== undefined && emVoo.size < SIMULTANEAS; p = proxima(h)) buscar(h, p);
      h.carregando = emVoo.size > 0;
    }

    /** Começa (ou continua) a buscar o histórico. `primeiras`: partes que a tela aberta precisa já. */
    function carregarHistorico(primeiras = []) {
      prioridade = primeiras;
      bombear();
    }

    /** Tenta de novo as partes que falharam, só elas. */
    function tentarDeNovo() {
      const h = estado.historico;
      if (!h) return;
      h.falhas.clear();
      bombear();
      avisarProgresso();
    }

    const enfileirar = (tarefa) => {
      fila = fila.then(tarefa).catch(async (erro) => {
        if (erro && erro.status === 401) return; // a sessão acabou: o app volta ao login
        aviso((erro && erro.message) || 'Não foi possível salvar. Os dados foram recarregados.');
        try { await hidratar(); aoRefazer(); } catch (_) { /* sem rede: mantém o que está na tela */ }
      });
      return fila;
    };

    const rota = (c, resto) => '/v2/centros/' + encodeURIComponent(c) + resto;
    const original = {
      confirmar: AEE.revisao.confirmar,
      guardarDigitacao: AEE.revisao.guardarDigitacao,
      finalizar: AEE.revisao.finalizar,
      atualizar: AEE.revisao.atualizar,
      descartarAtualizacao: AEE.revisao.descartarAtualizacao,
      editarComoAdmin: AEE.editarComoAdmin,
    };

    AEE.revisao.confirmar = function (est, centroId, grupoId, respostas, hoje) {
      const r = original.confirmar(est, centroId, grupoId, respostas, hoje);
      if (r.ok) {
        ultimaDigitacao.delete(centroId + ':' + grupoId);
        enfileirar(() => cliente.chamar('PUT', rota(centroId, '/rascunho/' + grupoId), { respostas, confirmar: true }));
      }
      return r;
    };
    AEE.revisao.guardarDigitacao = function (est, centroId, grupoId, respostas, hoje) {
      original.guardarDigitacao(est, centroId, grupoId, respostas, hoje);
      if (!respostas) return; // descartar a digitação é só local
      const chave = centroId + ':' + grupoId;
      const primeira = !ultimaDigitacao.has(chave);
      ultimaDigitacao.set(chave, respostas);
      if (primeira) {
        enfileirar(() => {
          const mais_nova = ultimaDigitacao.get(chave);
          ultimaDigitacao.delete(chave);
          return mais_nova ? cliente.chamar('PUT', rota(centroId, '/rascunho/' + grupoId), { respostas: mais_nova, confirmar: false }) : null;
        });
      }
    };
    AEE.revisao.finalizar = function (est, centroId, hoje) {
      const r = original.finalizar(est, centroId, hoje);
      if (r.ok) enfileirar(() => cliente.chamar('POST', rota(centroId, '/entrega')));
      return r;
    };
    AEE.revisao.atualizar = function (est, centroId, hoje) {
      const r = original.atualizar(est, centroId, hoje);
      if (r.ok) enfileirar(() => cliente.chamar('POST', rota(centroId, '/atualizacao')));
      return r;
    };
    AEE.revisao.descartarAtualizacao = function (est, centroId) {
      const havia = !!(est.rascunhos[centroId] && est.rascunhos[centroId].atualizacao);
      original.descartarAtualizacao(est, centroId);
      if (havia) enfileirar(() => cliente.chamar('DELETE', rota(centroId, '/atualizacao')));
    };
    AEE.editarComoAdmin = function (est, centroId, topicoId, resposta, hoje) {
      const r = original.editarComoAdmin(est, centroId, topicoId, resposta, hoje);
      if (r.ok) enfileirar(() => cliente.chamar('PATCH', rota(centroId, '/entrega'), { topicoId, resposta }));
      return r;
    };
    AEE.dados.analisar = function (est, centro, entrega, { situacao, frequente }, hoje) {
      entrega.analise = { situacao, frequente, finalizadaEm: hoje };
      centro.status = situacao;
      return enfileirar(() => cliente.chamar('POST', rota(centro.id, '/analise'), { situacao, frequente, ano: entrega.ano }));
    };

    return { hidratar, esperar: () => fila, carregarHistorico, tentarDeNovo };
  };
