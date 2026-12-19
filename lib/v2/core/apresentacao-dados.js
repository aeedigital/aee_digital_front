import { AEE } from '../aee.js';
  const pct = (parte, todo) => (todo ? Math.round((parte / todo) * 100) : 0);

  // Tudo o que a apresentação mostra, calculado com as mesmas funções do painel (os números batem com a tela).
  // filtro: { de, ate, regionalId } (regionalId vazio = todas as regionais)
  AEE.dadosApresentacao = function (base, filtro, hoje = AEE.HOJE) {
    const rec = AEE.recorte(base, filtro);
    const regional = filtro.regionalId ? AEE.regionalPorId(base, filtro.regionalId) : null;
    const indicadores = Object.fromEntries(AEE.indicadores(base, filtro, hoje).map((i) => [i.id, i]));
    const quadro = (id) => AEE.QUADROS.find((q) => q.id === id).calcular(base, filtro);

    const regionais = rec.regionais.map((r) => {
      const centros = rec.centros.filter((c) => c.regionalId === r.id);
      const feitos = centros.filter((c) => rec.porCentro.get(c.id));
      const n = (s) => centros.filter((c) => c.status === s).length;
      const anterior = AEE.indicadores(base, { ...filtro, regionalId: r.id }, hoje).find((i) => i.id === 'percentual').anterior;
      return {
        id: r.id, nome: r.nome, centros: centros.length, concluidas: feitos.length,
        percentual: pct(feitos.length, centros.length), percentualAnterior: anterior,
        semResposta: centros.length - feitos.length,
        integradas: n('Integrada'), inscritas: n('Inscrita'), pendentes: n('Pendente'),
        integradasNomes: centros.filter((c) => c.status === 'Integrada').map((c) => c.nome).sort((a, b) => a.localeCompare(b, 'pt-BR')),
        inscritasNomes: centros.filter((c) => c.status === 'Inscrita').map((c) => c.nome).sort((a, b) => a.localeCompare(b, 'pt-BR')),
        faltam: centros.filter((c) => !rec.porCentro.get(c.id)).map((c) => c.nome).sort((a, b) => a.localeCompare(b, 'pt-BR')),
      };
    }).filter((r) => r.centros > 0);

    const status = (s) => rec.centros.filter((c) => c.status === s).length;
    const entrega = (c) => rec.porCentro.get(c.id);
    const adesao = {
      integradas: status('Integrada'), inscritas: status('Inscrita'), pendentes: status('Pendente'),
      faltaResponder: rec.centros.filter((c) => !entrega(c)).length,
      aguardaAnalise: rec.centros.filter((c) => entrega(c) && !entrega(c).analise).length,
      finalizada: rec.centros.filter((c) => entrega(c) && entrega(c).analise).length,
    };

    // Comparação com o ano anterior só entra quando o ano anterior é comparável: se tem menos de 30% do que
    // já foi concluído agora, o histórico provavelmente está incompleto (ex.: cadastros antigos ainda não convertidos)
    const evolucao = AEE.evolucao(base, filtro, hoje, 'concluidas');
    const atual = evolucao.series[0].pontos;
    const anterior = evolucao.series[1] ? evolucao.series[1].pontos : null;
    const comparavel = !!anterior && anterior[anterior.length - 1].valor >= 0.3 * atual[atual.length - 1].valor;
    if (!comparavel) {
      evolucao.series = evolucao.series.slice(0, 1);
      for (const i of Object.values(indicadores)) i.anterior = null;
      for (const r of regionais) r.percentualAnterior = null;
    }

    return {
      semComparacao: !comparavel && !!anterior,
      ano: Number(filtro.ate.slice(0, 4)),
      escopo: regional ? regional.nome : 'Todas as regionais',
      regional: regional ? regional.nome : null,
      de: filtro.de, ate: filtro.ate, hoje,
      periodo: AEE.dataBR(filtro.de) + ' a ' + AEE.dataBR(filtro.ate),
      geradoEm: AEE.dataBR(hoje),
      periodoAberto: filtro.ate >= hoje,
      indicadores, evolucao,
      regionais, adesao, nEntregas: rec.entregas.length,
      trabalhos: quadro('trabalhos').linhas, acessibilidade: quadro('acessibilidade').linhas,
    };
  };
