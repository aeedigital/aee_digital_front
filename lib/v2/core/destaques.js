import { AEE } from '../aee.js';
  const plural = (n, um, varios) => n + ' ' + (n === 1 ? um : varios);
  const lista = (nomes) => (nomes.length > 1 ? nomes.slice(0, -1).join(', ') + ' e ' + nomes[nomes.length - 1] : nomes.join(''));
  const iso = (br) => br.split('/').reverse().join('-');
  const diaMes = (br) => br.slice(0, 5);
  const dias = (de, ate) => Math.round((Date.parse(ate + 'T00:00:00Z') - Date.parse(de + 'T00:00:00Z')) / 86400000);
  const porNome = (a, b) => a.nome.localeCompare(b.nome, 'pt-BR');

  // Frases e títulos calculados por regras fixas a partir dos dados da apresentação.
  // Cada regra só devolve texto quando a condição vale; sem dado suficiente, a frase não aparece.
  AEE.destaques = function (d) {
    const { indicadores: ind, regionais } = d;
    const total = ind.total.valor;
    const pontos = d.evolucao.series[0].pontos;
    const anteriores = d.evolucao.series[1] ? d.evolucao.series[1].pontos : null;
    const porDia = pontos.map((p, i) => ({ rotulo: p.rotulo, n: p.valor - (i ? pontos[i - 1].valor : 0) }));

    // ---- evolução
    const pico = porDia.reduce((m, x) => (x.n > m.n ? x : m), { n: 0 });
    const ultimo = [...porDia].reverse().find((x) => x.n > 0);
    const metade = total > 0 ? pontos.find((p) => p.valor >= Math.ceil(total / 2)) : null;
    const frasePico = pico.n > 0 ? `${diaMes(pico.rotulo)} foi o dia com mais entregas (${pico.n}).` : null;
    const fraseMetade = metade ? `Metade dos centros concluiu até ${diaMes(metade.rotulo)}.` : null;
    let fraseUltima = null;
    if (ultimo) {
      const atras = dias(iso(ultimo.rotulo), d.hoje);
      fraseUltima = d.periodoAberto && atras >= 0
        ? 'A última entrega foi ' + (atras === 0 ? 'hoje.' : atras === 1 ? 'ontem.' : `há ${atras} dias.`)
        : `A última entrega foi em ${diaMes(ultimo.rotulo)}.`;
    }
    const atual = pontos[pontos.length - 1].valor;
    let tituloEvolucao = `${plural(atual, 'revisão concluída', 'revisões concluídas')} no período`;
    if (anteriores) {
      const diff = atual - anteriores[anteriores.length - 1].valor;
      tituloEvolucao = `Já são ${atual} revisões concluídas, ` + (diff > 0 ? `${diff} a mais que`
        : diff < 0 ? `${-diff} a menos que` : 'o mesmo número de') + ' na mesma data do ano passado';
    }

    // ---- regionais
    const ordenadas = [...regionais].sort((a, b) => b.percentual - a.percentual || porNome(a, b));
    const abaixo = ordenadas.filter((r) => r.percentual < 50).reverse();
    const semResposta = regionais.filter((r) => r.semResposta > 0).sort((a, b) => b.semResposta - a.semResposta || porNome(a, b));
    const totalSemResposta = semResposta.reduce((s, r) => s + r.semResposta, 0);
    const concentracao = semResposta.length >= 3 && totalSemResposta > 0
      ? Math.round((semResposta.slice(0, 3).reduce((s, r) => s + r.semResposta, 0) / totalSemResposta) * 100) : null;
    const fraseAbaixo = abaixo.length ? `${plural(abaixo.length, 'regional ainda abaixo', 'regionais ainda abaixo')} de 50%.` : null;
    const fraseConcentracao = concentracao !== null
      ? `As 3 regionais com mais pendências somam ${concentracao}% dos centros sem resposta.` : null;
    const fraseSemResposta = d.regional && totalSemResposta > 0
      ? `${plural(totalSemResposta, 'centro ainda não respondeu', 'centros ainda não responderam')}.` : null;

    // ---- resumo
    const p = ind.percentual.valor;
    let tituloResumo = total ? `${p}% dos centros concluíram o cadastro` : 'Ainda não há centros ativos neste recorte';
    if (total && ind.percentual.anterior !== null) {
      const diff = p - ind.percentual.anterior;
      tituloResumo += diff > 0 ? `, ${plural(diff, 'ponto', 'pontos')} acima do ano anterior`
        : diff < 0 ? `, ${plural(-diff, 'ponto', 'pontos')} abaixo do ano anterior` : ', igual ao ano anterior';
    }

    // ---- adesão
    const a = d.adesao;
    const tituloAdesao = `${total ? Math.round((a.integradas / total) * 100) : 0}% dos centros já são integrados`
      + (a.faltaResponder > 0 ? `; falta resposta em ${a.faltaResponder}` : '; todos já responderam');

    // ---- ranking
    const lideres = ordenadas.slice(0, 3).map((r) => r.nome);
    const tituloRanking = `${lista(lideres)} ${lideres.length === 1 ? 'lidera' : 'lideram'}; `
      + (abaixo.length ? `${plural(abaixo.length, 'regional pede', 'regionais pedem')} atenção` : 'nenhuma regional está abaixo de 50%');
    const ranking = [`Melhores: ${lista(lideres)}.`];
    if (abaixo.length) ranking.push(`Abaixo de 50%: ${lista(abaixo.slice(0, 4).map((r) => r.nome))}${abaixo.length > 4 ? ` e mais ${abaixo.length - 4}` : ''}.`);
    if (ordenadas.length > 1) ranking.push(`Entre a primeira e a última regional há ${ordenadas[0].percentual - ordenadas[ordenadas.length - 1].percentual} pontos de diferença.`);

    // ---- atenção, composição, trabalhos
    const tituloAtencao = semResposta.length
      ? `${plural(totalSemResposta, 'centro ainda não respondeu', 'centros ainda não responderam')}; ${semResposta[0].nome} concentra ${semResposta[0].semResposta}` : '';
    const atencao = [];
    if (fraseConcentracao) atencao.push(fraseConcentracao);
    if (semResposta.length) atencao.push(`${semResposta.length} de ${regionais.length} regionais têm centros sem resposta.`);
    const maior = [...regionais].sort((x, y) => y.centros - x.centros || porNome(x, y))[0];
    const totalCentros = regionais.reduce((s, r) => s + r.centros, 0);
    const tituloComposicao = maior
      ? `${maior.nome} é a maior regional, com ${plural(maior.centros, 'casa ativa', 'casas ativas')} (${Math.round((maior.centros / totalCentros) * 100)}% do total)` : '';
    const topo = [...d.trabalhos].sort((x, y) => y[1] - x[1])[0];
    const tituloTrabalhos = topo && topo[1] > 0 ? `${topo[0]} é o trabalho mais oferecido, em ${topo[2]}% das casas` : '';
    const porPercentual = [...d.trabalhos].sort((x, y) => x[2] - y[2] || x[0].localeCompare(y[0], 'pt-BR'));
    const poucos = porPercentual.slice(0, 3);
    const trabalhos = topo && topo[1] > 0
      ? [`Menos oferecidos: ${lista(poucos.map((l) => `${l[0]} (${l[2]}%)`))}.`, `Ainda faltam casas para desenvolver esses trabalhos.`] : [];

    return {
      tituloResumo, resumo: [frasePico, fraseMetade, fraseAbaixo, fraseConcentracao, fraseSemResposta, fraseUltima].filter(Boolean).slice(0, 3),
      tituloEvolucao, evolucao: [frasePico, fraseMetade, fraseUltima].filter(Boolean),
      tituloAdesao, tituloRanking, ranking, tituloAtencao, atencao, tituloComposicao, tituloTrabalhos, trabalhos,
      ordenadas, semResposta, totalSemResposta,
    };
  };

  AEE.listarNomes = lista;
