import { AEE } from '../aee.js';
  const CHAVE = 'aee-prototipo-v1';
  const VERSAO = 4;

  const chaveEntrega = (e) => e.centroId + ':' + e.ano;
  const copia = (x) => JSON.parse(JSON.stringify(x));
  AEE.copia = copia;

  const objeto = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);
  const texto = (x) => typeof x === 'string';
  const listaDe = (x, valido) => Array.isArray(x) && x.every((i) => objeto(i) && valido(i));
  const respostasValidas = (r) => objeto(r) && AEE.TOPICOS.every((t) => objeto(r[t.id]) && objeto(r[t.id].valores));
  const registroValido = (e) => texto(e.centroId) && Number.isInteger(e.ano) && texto(e.entregueEm) && respostasValidas(e.respostas);

  // o conteúdo precisa estar certo por dentro, não só ser um JSON válido
  function lerSalvo(armazenamento) {
    try {
      const d = JSON.parse(armazenamento.getItem(CHAVE));
      if (!objeto(d) || d.versao !== VERSAO) return null;
      if (!listaDe(d.entregas, registroValido)) return null;
      if (!listaDe(d.centros, (c) => texto(c.id) && texto(c.nome) && texto(c.apelido) && texto(c.status))) return null;
      if (!listaDe(d.alteracoes, (a) => texto(a.centroId) && texto(a.em) && !!AEE.topico(a.topicoId) && objeto(a.antes) && objeto(a.depois))) return null;
      if (!objeto(d.rascunhos) || !Object.values(d.rascunhos).every((r) => objeto(r) && Number.isInteger(r.ano) &&
        Array.isArray(r.confirmados) && respostasValidas(r.respostas) && (r.digitando === undefined ||
        (objeto(r.digitando) && Object.values(r.digitando).every((grupo) => objeto(grupo) &&
          Object.values(grupo).every((x) => objeto(x) && objeto(x.valores))))))) return null;
      if (d.acessos !== undefined && !listaDe(d.acessos, (a) => texto(a.centroId) && texto(a.hash) && texto(a.geradoPor) && texto(a.geradoEm) && texto(a.validoAte))) return null;
      if (d.dias !== undefined && !(Number.isInteger(d.dias) && d.dias >= 0 && d.dias <= 3650)) return null;
      if (d.periodoTela !== undefined && !(objeto(d.periodoTela) && texto(d.periodoTela.de) && texto(d.periodoTela.ate))) return null;
      return d;
    } catch (_) {
      return null;
    }
  }

  AEE.criarEstado = function (armazenamento, { vazio = false } = {}) {
    let originais;
    const estado = {};

    function montar(salvo) {
      const base = vazio ? AEE.baseVazia() : AEE.gerarBase(1);
      originais = {
        entregas: new Map(base.entregas.map((e) => [chaveEntrega(e), JSON.stringify(e)])),
        centros: new Map(base.centros.map((c) => [c.id, JSON.stringify(c)])),
      };
      estado.base = base;
      // histórico do formulário antigo, carregado por regional depois do painel abrir (dados/espelho.js)
      estado.historico = { partes: [], feitas: new Set(), falhas: new Set(), carregando: false };
      estado.rascunhos = {};
      estado.acessos = [];
      estado.dias = 0;
      const aberto = base.periodos[base.periodos.length - 1] || { de: '', ate: '' };
      estado.periodoTela = { de: aberto.de, ate: aberto.ate };
      if (!salvo) return;
      for (const e of salvo.entregas) {
        const i = base.entregas.findIndex((x) => chaveEntrega(x) === chaveEntrega(e));
        if (i >= 0) base.entregas[i] = e;
        else base.entregas.push(e);
      }
      for (const c of salvo.centros) {
        const i = base.centros.findIndex((x) => x.id === c.id);
        if (i >= 0) base.centros[i] = c;
      }
      base.alteracoes = salvo.alteracoes;
      estado.rascunhos = salvo.rascunhos;
      estado.acessos = salvo.acessos || [];
      estado.dias = salvo.dias || 0;
      if (salvo.periodoTela && salvo.periodoTela.de && salvo.periodoTela.ate) estado.periodoTela = salvo.periodoTela;
    }

    estado.salvar = function () {
      const { base } = estado;
      const dados = {
        versao: VERSAO,
        entregas: base.entregas.filter((e) => originais.entregas.get(chaveEntrega(e)) !== JSON.stringify(e)),
        centros: base.centros.filter((c) => originais.centros.get(c.id) !== JSON.stringify(c)),
        alteracoes: base.alteracoes,
        rascunhos: estado.rascunhos,
        acessos: estado.acessos,
        dias: estado.dias,
        periodoTela: estado.periodoTela,
      };
      try {
        armazenamento.setItem(CHAVE, JSON.stringify(dados));
        return true;
      } catch (_) {
        return false; // sem armazenamento, a demonstração segue na memória
      }
    };

    // outra aba salvou: parte do que está guardado, para não apagar o trabalho dela
    estado.recarregar = function () {
      montar(lerSalvo(armazenamento));
    };

    estado.reiniciar = function () {
      try { armazenamento.removeItem(CHAVE); } catch (_) { /* armazenamento indisponível */ }
      montar(null);
    };

    montar(lerSalvo(armazenamento));
    return estado;
  };
