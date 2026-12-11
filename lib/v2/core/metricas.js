import { AEE } from '../aee.js';

  const pct = (parte, todo) => (todo ? Math.round((parte / todo) * 100) : 0);
  const ponto = (rotulo, valor) => ({ rotulo, valor });
  const serie = (nome, pontos) => ({ nome, pontos });
  const diaSeguinte = (iso) => new Date(Date.parse(iso + 'T00:00:00Z') + 86400000).toISOString().slice(0, 10);
  const br = (iso) => (iso ? iso.split('-').reverse().join('/') : '');
  const umAnoAntes = (iso) => {
    const s = (Number(iso.slice(0, 4)) - 1) + iso.slice(4);
    return s.endsWith('-02-29') ? s.slice(0, 8) + '28' : s;
  };
  AEE.dataBR = br;
  AEE.statusProgresso = (p) => (p >= 100 ? 'Completo' : p <= 0 ? 'Pendente' : 'Em progresso');

  // centros ativos do filtro e a revisão mais recente de cada um dentro do período
  function recorte(base, filtro) {
    const centros = AEE.centrosAtivos(base).filter((c) => !filtro.regionalId || c.regionalId === filtro.regionalId);
    const ids = new Set(centros.map((c) => c.id));
    const porCentro = new Map();
    for (const e of base.entregas) {
      if (e.origem !== 'revisao' || !ids.has(e.centroId) || e.entregueEm < filtro.de || e.entregueEm > filtro.ate) continue;
      const atual = porCentro.get(e.centroId);
      if (!atual || e.entregueEm > atual.entregueEm) porCentro.set(e.centroId, e);
    }
    const regionais = base.regionais.filter((r) => !filtro.regionalId || r.id === filtro.regionalId);
    return { centros, regionais, porCentro, entregas: [...porCentro.values()] };
  }
  AEE.recorte = recorte;

  AEE.paginar = (lista, pagina, porPagina) => {
    const paginas = Math.max(1, Math.ceil(lista.length / porPagina));
    const atual = Math.min(paginas, Math.max(1, pagina || 1));
    const inicio = (atual - 1) * porPagina;
    const itens = lista.slice(inicio, inicio + porPagina);
    return { itens, pagina: atual, paginas, de: itens.length ? inicio + 1 : 0, ate: inicio + itens.length };
  };

  const valores = (entrega, topico) => (entrega.respostas[topico] && entrega.respostas[topico].valores) || {};
  const comTrabalho = (entregas, topico) => entregas.filter((e) => e.respostas[topico] && e.respostas[topico].oferece === true);
  const daRegional = (rec, regional) => {
    const centros = rec.centros.filter((c) => c.regionalId === regional.id);
    return { centros, entregas: centros.map((c) => rec.porCentro.get(c.id)).filter(Boolean) };
  };

  AEE.indicadores = function (base, filtro, hoje = AEE.HOJE) {
    const calcular = (f) => {
      const rec = recorte(base, f);
      return {
        total: rec.centros.length,
        concluidas: rec.entregas.length,
        pendentes: rec.centros.length - rec.entregas.length,
        percentual: pct(rec.entregas.length, rec.centros.length),
        integradas: rec.centros.filter((c) => c.status === 'Integrada').length,
        inscritas: rec.centros.filter((c) => c.status === 'Inscrita').length,
      };
    };
    const agora = calcular(filtro);
    // período em andamento: compara até o mesmo dia, não contra o ano anterior inteiro
    const fim = filtro.de <= hoje && hoje < filtro.ate ? hoje : filtro.ate;
    const comparadoAte = umAnoAntes(fim);
    const antes = calcular({ ...filtro, de: umAnoAntes(filtro.de), ate: comparadoAte });
    // situação cadastral é uma foto de hoje: não há valor anterior
    const comparaveis = new Set(['concluidas', 'pendentes', 'percentual']);
    return [
      ['total', 'Centros ativos'], ['concluidas', 'Revisões concluídas'], ['pendentes', 'Revisões pendentes'],
      ['percentual', 'Concluído (%)'], ['integradas', 'Integradas'], ['inscritas', 'Inscritas'],
    ].map(([id, rotulo]) => ({
      id, rotulo, valor: agora[id], anterior: comparaveis.has(id) && antes.concluidas > 0 ? antes[id] : null, comparadoAte,
    }));
  };

  // evolução acumulada ao longo do período, dia a dia, contra o mesmo trecho do ano anterior.
  // medida: 'concluidas' | 'pendentes' | 'percentual'. É o que o minigráfico do card resume e o gráfico ampliado detalha.
  AEE.evolucao = function (base, filtro, hoje, medida) {
    const fim = filtro.de <= hoje && hoje < filtro.ate ? hoje : filtro.ate;
    const acumulado = (de, ate) => {
      const rec = recorte(base, { ...filtro, de, ate });
      const porDia = {};
      for (const e of rec.entregas) porDia[e.entregueEm] = (porDia[e.entregueEm] || 0) + 1;
      const dias = [];
      let soma = 0;
      for (let d = de; d <= ate; d = diaSeguinte(d)) {
        soma += porDia[d] || 0;
        const v = medida === 'pendentes' ? rec.centros.length - soma
          : medida === 'percentual' ? (rec.centros.length ? Math.round((soma / rec.centros.length) * 1000) / 10 : 0) : soma;
        dias.push({ dia: d, valor: v, bruto: soma });
      }
      return dias;
    };
    const atual = acumulado(filtro.de, fim);
    const ant = acumulado(umAnoAntes(filtro.de), umAnoAntes(fim)).slice(0, atual.length);
    const temAnterior = ant.length > 0 && ant[ant.length - 1].bruto > 0;
    const sufixo = medida === 'percentual' ? '%' : '';
    const nomes = { concluidas: 'Revisões concluídas', pendentes: 'Revisões pendentes', percentual: 'Concluído (%)' };
    const series = [serie(nomes[medida] + ' (período atual)', atual.map((x) => ponto(br(x.dia), x.valor)))];
    if (temAnterior) series.push(serie('Mesmo período do ano anterior', ant.map((x) => ponto(br(x.dia), x.valor))));
    return {
      titulo: 'Evolução: ' + nomes[medida], sufixo, series,
      colunas: ['Data', nomes[medida] + (sufixo ? ' (%)' : ''), ...(temAnterior ? ['Data um ano antes', 'Um ano antes'] : [])],
      linhas: atual.map((x, i) => [br(x.dia), x.valor, ...(temAnterior ? [br(ant[i] ? ant[i].dia : ''), ant[i] ? ant[i].valor : ''] : [])]),
    };
  };

  const quadro = (id, tituloQuadro, grafico, calcular) => ({
    id, titulo: tituloQuadro, grafico,
    calcular: (base, filtro) => calcular(recorte(base, filtro), base, filtro),
  });

  AEE.QUADROS = [
    quadro('porDia', 'Revisões por dia', 'linha', (rec, base, filtro) => {
      const contagem = {};
      for (const e of rec.entregas) contagem[e.entregueEm] = (contagem[e.entregueEm] || 0) + 1;
      const dias = Object.keys(contagem).sort();
      const pontos = [];
      if (dias.length) {
        // dias sem entrega aparecem como zero; em períodos muito longos, do primeiro ao último registro
        const longo = (Date.parse(filtro.ate) - Date.parse(filtro.de)) / 86400000 > 200;
        const inicio = longo ? dias[0] : filtro.de;
        const fim = longo ? dias[dias.length - 1] : filtro.ate;
        for (let d = inicio; d <= fim; d = diaSeguinte(d)) {
          if (longo && !contagem[d]) continue;
          pontos.push(ponto(br(d), contagem[d] || 0));
        }
      }
      return { series: [serie('Revisões', pontos)], colunas: ['Data', 'Revisões'], linhas: pontos.map((p) => [p.rotulo, p.valor]) };
    }),

    quadro('respostas', 'Respondidos e faltando', 'rosca', (rec) => {
      const feitos = rec.entregas.length;
      const faltam = rec.centros.length - feitos;
      return {
        series: [serie('Centros', [ponto('Respondidos', feitos), ponto('Faltando', faltam)])],
        colunas: ['Situação', 'Centros', '%'],
        linhas: [['Respondidos', feitos, pct(feitos, rec.centros.length)], ['Faltando', faltam, pct(faltam, rec.centros.length)]],
      };
    }),

    quadro('progresso', 'Progresso por regional', 'barrasH', (rec) => {
      const linhas = rec.regionais.map((r) => {
        const d = daRegional(rec, r);
        const p = pct(d.entregas.length, d.centros.length);
        return [r.nome, d.entregas.length, d.centros.length, p, AEE.statusProgresso(p)];
      });
      return {
        series: [serie('Concluído (%)', linhas.map((l) => ponto(l[0], l[3])))],
        colunas: ['Regional', 'Entregues', 'Centros', '%', 'Situação'], linhas,
      };
    }),

    quadro('composicao', 'Composição das regionais', 'empilhada', (rec) => {
      const linhas = rec.regionais.map((r) => {
        const d = daRegional(rec, r);
        const n = (s) => d.centros.filter((c) => c.status === s).length;
        return [r.nome, n('Integrada'), n('Inscrita'), n('Pendente'), d.centros.length];
      });
      return {
        series: ['Integradas', 'Inscritas', 'Pendentes'].map((nome, i) => serie(nome, linhas.map((l) => ponto(l[0], l[i + 1])))),
        colunas: ['Regional', 'Integradas', 'Inscritas', 'Pendentes', 'Total'], linhas,
      };
    }),

    quadro('trabalhos', 'Trabalhos oferecidos', 'barrasH', (rec) => {
      const linhas = AEE.TOPICOS.filter((t) => t.tipo === 'trabalho').map((t) => {
        const n = comTrabalho(rec.entregas, t.id).length;
        return [t.titulo, n, pct(n, rec.entregas.length)];
      });
      return {
        series: [serie('Centros que oferecem', linhas.map((l) => ponto(l[0], l[1])))],
        colunas: ['Trabalho', 'Centros que oferecem', '% das revisões'], linhas,
      };
    }),

    quadro('outros', 'Trabalhos sociais', 'barrasH', (rec) => {
      const nomes = { cestas: 'Entrega de cestas básicas', gestante: 'Apoio à gestante' };
      const linhas = Object.entries(nomes).map(([id, nome]) => {
        const n = rec.entregas.filter((e) => valores(e, 'outros')[id] === true).length;
        return [nome, n, pct(n, rec.entregas.length)];
      });
      return {
        series: [serie('Centros', linhas.map((l) => ponto(l[0], l[1])))],
        colunas: ['Trabalho', 'Centros', '% das revisões'], linhas,
      };
    }),

    quadro('acessibilidade', 'Acessibilidade das casas', 'barrasH', (rec) => {
      const linhas = AEE.topico('centro').campos.find((c) => c.id === 'acessibilidade').opcoes.map((op) => {
        const n = rec.entregas.filter((e) => valores(e, 'centro').acessibilidade === op).length;
        return [op, n, pct(n, rec.entregas.length)];
      });
      return {
        series: [serie('Centros', linhas.map((l) => ponto(l[0], l[1])))],
        colunas: ['Possui acessibilidade?', 'Centros', '% das revisões'], linhas,
      };
    }),

    quadro('avaliacoes', 'Autoavaliação e avaliação do cadastro', 'barrasH', (rec) => {
      const perguntas = [['Autoavaliação', 'autoavaliacao', 'situacao'], ['Avaliação do cadastro', 'avaliacao', 'nota']];
      const series = perguntas.map(([nome, topico, campo]) => serie(nome, AEE.topico(topico).campos[0].opcoes
        .map((op) => ponto(op, rec.entregas.filter((e) => valores(e, topico)[campo] === op).length))));
      return {
        series, colunas: ['Pergunta', 'Resposta', 'Centros'],
        linhas: series.flatMap((s) => s.pontos.map((p) => [s.nome, p.rotulo, p.valor])),
      };
    }),

    quadro('pendencias', 'Pendências', 'lista', (rec, base) => {
      const linhas = [];
      for (const c of rec.centros) {
        const e = rec.porCentro.get(c.id);
        if (e && e.analise) continue;
        linhas.push([(AEE.regionalPorId(base, c.regionalId) || {}).nome || '', c.nome,
          e ? 'Aguarda análise do coordenador' : 'Falta responder', e ? br(e.entregueEm) : '']);
      }
      linhas.sort((a, b) => a[0].localeCompare(b[0], 'pt-BR') || a[1].localeCompare(b[1], 'pt-BR'));
      const n = (t) => linhas.filter((l) => l[2] === t).length;
      return {
        series: [serie('Pendências', [ponto('Falta responder', n('Falta responder')),
          ponto('Aguarda análise do coordenador', n('Aguarda análise do coordenador'))]),
        serie('Falta responder por regional', rec.regionais
          .map((r) => ponto(r.nome, linhas.filter((l) => l[0] === r.nome && l[2] === 'Falta responder').length))
          .filter((p) => p.valor > 0).sort((a, b) => b.valor - a.valor || a.rotulo.localeCompare(b.rotulo, 'pt-BR')))],
        colunas: ['Regional', 'Centro', 'Pendência', 'Entregue em'], linhas,
      };
    }),
  ];

  // relatório: uma linha por centro ativo, com o que se sabe do cadastro do ano escolhido
  AEE.linhasDoRelatorio = function (base, { regionalId: regional, ano: anoEscolhido }) {
    return AEE.centrosAtivos(base)
      .filter((c) => !regional || c.regionalId === regional)
      .map((c) => {
        const e = AEE.entregasDoCentro(base, c.id).find((x) => x.ano === anoEscolhido && x.origem === 'revisao');
        const r = AEE.regionalPorId(base, c.regionalId);
        const analise = e && e.analise;
        return {
          centro: c,
          texto: [r ? r.nome : '', c.nome, !e ? 'Falta responder' : analise ? 'Análise finalizada' : 'Aguarda análise',
            analise ? analise.situacao : c.status || '', analise ? analise.frequente : '', e ? e.entregueEm : ''],
        };
      });
  };
