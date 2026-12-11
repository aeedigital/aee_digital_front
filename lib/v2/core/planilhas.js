import { AEE } from '../aee.js';
  const celula = (v, e) => ({ v, e });

  // ---------- quadros do painel ----------
  AEE.abaDoQuadro = (titulo, filtro, nomeRegional, resultado) => {
    const colunas = resultado.colunas;
    const linhas = [
      [celula(titulo, 'titulo')],
      [celula('Período: ' + AEE.dataBR(filtro.de) + ' até ' + AEE.dataBR(filtro.ate), 'subtitulo')],
      [celula('Regional: ' + (nomeRegional || 'Todas'), 'subtitulo')],
      [],
      colunas.map((c) => celula(c, 'cabecalho')),
      ...resultado.linhas.map((l) => l.map((v) => celula(v, typeof v === 'number' ? 'centro' : 'dado'))),
    ];
    const larguras = colunas.map((c, j) => Math.min(60, Math.max(14, String(c).length + 4,
      ...resultado.linhas.map((l) => String(l[j]).split('\n').reduce((m, t) => Math.max(m, t.length), 0) + 3))));
    return { nome: titulo, linhas, larguras, congelar: { linhas: 5 }, filtro: 5 };
  };

  AEE.planilhaDoQuadro = (titulo, filtro, nomeRegional, resultado) => ({
    arquivo: AEE.slug(titulo) + '_' + filtro.de + '_a_' + filtro.ate + '.xlsx',
    bytes: AEE.criarXlsx([AEE.abaDoQuadro(titulo, filtro, nomeRegional, resultado)]),
  });

  // ---------- um centro por linha ----------
  const SIM_NAO = (v) => (v === true ? 'Sim' : v === false ? 'Não' : '');
  const SEM = (rotulo) => rotulo.replace(/\s*\(se houver\)/i, '').replace(/\?$/, '');
  const RENOMEAR = { gestante: 'Apoio à gestante', cestas: 'Entrega cestas básicas', autorizaSite: 'Autoriza divulgação no site da AEE', acessibilidade: 'Nível de acessibilidade do espaço' };
  // já aparecem nas colunas fixas do começo da planilha
  const REPETIDAS = new Set(['centro.regional', 'centro.nome']);

  function colunasDoCadastro() {
    const lista = [];
    for (const grupo of AEE.GRUPOS) {
      for (const id of grupo.topicos) {
        const t = AEE.topico(id);
        const faixa = grupo.id === 'casa' || grupo.id === 'avaliacao' ? t.titulo : grupo.titulo;
        if (t.tipo === 'trabalho') {
          lista.push({ faixa, nome: t.titulo, largura: 15, centro: true, valor: (r) => (r[id].oferece === true ? 'Sim' : 'Não') });
          for (const c of t.campos) {
            lista.push({
              faixa, nome: t.titulo + (c.tipo === 'agendas' ? ': dias e horários' : ': dia e horário'), largura: 20,
              valor: (r) => (c.tipo === 'agendas' ? AEE.atendimentosDe(r[id]).join('\n') : AEE.atendimentosDe({ oferece: r[id].oferece, valores: { agendas: [r[id].valores[c.id]] } }).join('\n')),
            });
          }
          continue;
        }
        for (const c of t.campos.filter((x) => !REPETIDAS.has(id + '.' + x.id))) {
          const unico = grupo.id === 'avaliacao' && t.campos.length === 1;
          lista.push({
            faixa, nome: unico ? t.titulo : RENOMEAR[c.id] || SEM(c.rotulo),
            largura: c.tipo === 'email' ? 30 : c.tipo === 'simnao' ? 15 : c.id === 'endereco' ? 32 : c.tipo === 'nivel' ? 18 : 22,
            centro: c.tipo === 'simnao',
            valor: (r, base) => (c.tipo === 'simnao' ? SIM_NAO(r[id].valores[c.id])
              : c.tipo === 'nivel' ? r[id].valores[c.id] || '' : AEE.textoDoValor(c, r[id].valores[c.id], base)),
          });
        }
      }
    }
    return lista;
  }

  AEE.abaDeCentros = ({ base, centros, titulo, ano, comRegional = false }) => {
    const ctx = (centro) => {
      const entregas = AEE.entregasDoCentro(base, centro.id);
      const deste = entregas.find((e) => e.ano === ano && e.origem === 'revisao');
      const ultima = entregas[0];
      const respostas = ultima ? ultima.respostas : null;
      return { deste, ultima, respostas };
    };
    const situacao = (d) => (!d.deste ? 'Falta responder' : d.deste.analise ? 'Análise finalizada' : 'Aguarda análise');
    const regionalDe = (c) => { const r = AEE.regionalPorId(base, c.regionalId); return r ? r.nome : ''; };
    const fixas = [
      { faixa: 'Cadastro', nome: 'Centro', largura: 36, valor: (d, c) => c.nome },
      ...(comRegional ? [{ faixa: 'Cadastro', nome: 'Regional', largura: 20, valor: (d, c) => regionalDe(c) }] : []),
      { faixa: 'Cadastro', nome: 'Situação do cadastro', largura: 20, valor: (d) => situacao(d) },
      { faixa: 'Cadastro', nome: 'Entregue em', largura: 14, centro: true, valor: (d) => (d.deste ? AEE.dataBR(d.deste.entregueEm) : '') },
      { faixa: 'Cadastro', nome: 'Dados de', largura: 11, centro: true, valor: (d) => (d.ultima ? String(d.ultima.ano) : '') },
      { faixa: 'Cadastro', nome: 'Classificação', largura: 16, centro: true, valor: (d) => (d.deste && d.deste.analise ? d.deste.analise.situacao : '') },
      { faixa: 'Cadastro', nome: 'Frequente nas reuniões', largura: 14, centro: true, valor: (d) => (d.deste && d.deste.analise ? d.deste.analise.frequente : '') },
    ];
    const cols = [...fixas.map((c) => ({ ...c, fixa: true })), ...colunasDoCadastro()];
    const dadosDe = centros.map((c) => ctx(c));
    const cabecalho = cols.map((c) => celula(c.nome, 'cabecalho'));

    // faixa de grupos: o nome na primeira coluna e as demais mescladas; duas cores se alternam
    const faixa = [];
    const mesclar = [];
    let inicio = 0;
    let numeroDaFaixa = 0;
    cols.forEach((c, i) => {
      if (i !== cols.length - 1 && cols[i + 1].faixa === c.faixa) return;
      const estilo = numeroDaFaixa % 2 ? 'grupo2' : 'grupo';
      for (let k = inicio; k <= i; k++) faixa[k] = celula(k === inicio ? c.faixa : '', estilo);
      if (i > inicio) mesclar.push(`${AEE.colunaXlsx(inicio)}4:${AEE.colunaXlsx(i)}4`);
      inicio = i + 1;
      numeroDaFaixa += 1;
    });

    const linhas = dadosDe.map((d, k) => cols.map((c) => {
      const v = c.fixa ? c.valor(d, centros[k]) : (d.respostas ? c.valor(d.respostas, base) : '');
      return celula(v, c.centro ? 'centro' : 'dado');
    }));
    return {
      nome: 'Centros',
      linhas: [
        [celula(titulo + ' · cadastro ' + ano, 'titulo')],
        [celula(centros.length + (centros.length === 1 ? ' centro' : ' centros') + '. Cada linha traz os dados mais recentes do centro; a coluna "Dados de" mostra o ano.', 'subtitulo')],
        [],
        faixa,
        cabecalho,
        ...linhas,
      ],
      larguras: cols.map((c) => c.largura),
      congelar: { linhas: 5, colunas: 1 },
      filtro: 5,
      mesclar,
    };
  };

  AEE.planilhaDeCentros = (opcoes) => ({
    arquivo: AEE.slug(opcoes.titulo) + '_cadastro-' + opcoes.ano + '.xlsx',
    bytes: AEE.criarXlsx([AEE.abaDeCentros(opcoes)]),
  });
