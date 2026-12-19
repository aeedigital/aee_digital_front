import { AEE } from '../aee.js';

  // Modo API. As telas continuam usando a mesma lógica local (AEE.revisao.*), que responde na hora;
  // cada operação que muda dados é repetida no servidor, em fila, e o servidor valida de novo.
  // Se o servidor recusar, o estado local é refeito a partir do servidor e a pessoa é avisada.
  AEE.ligarApi = function (estado, cliente, { aviso = () => {}, aoRefazer = () => {} } = {}) {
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
      const d = await cliente.chamar('GET', '/v2/dados');
      base.centros = d.centros;
      base.regionais = d.regionais;
      base.periodos = d.periodos;
      base.entregas = d.entregas;
      base.alteracoes = d.alteracoes || [];
      estado.rascunhos = {};
      if (base.periodos.length) {
        const p = base.periodos[base.periodos.length - 1];
        estado.periodoTela = { de: p.de, ate: p.ate };
      }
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

    return { hidratar, esperar: () => fila };
  };
