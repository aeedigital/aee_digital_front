import { AEE } from '../aee.js';
  const P = AEE.pptx;
  const C = P.cores;
  const ML = 0.6; // margem lateral
  const LARGURA = 12.133; // área útil
  const FRASE_POR_POLEGADA = 9.2; // caracteres por polegada em 14 pt (estimativa para dimensionar caixas)

  const cortar = (t, max) => (t.length > max ? t.slice(0, max - 1).trimEnd() + '…' : t);
  const sinal = (n) => (n > 0 ? '+' + n : n < 0 ? '−' + Math.abs(n) : '0');

  // arredonda o máximo de um eixo para um valor "redondo" e devolve os valores das linhas de grade
  function eixo(maximo) {
    const v = Math.max(maximo, 1);
    const bruto = v / 4;
    const e = 10 ** Math.floor(Math.log10(bruto));
    const f = bruto / e;
    const passo = (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * e;
    const n = Math.max(1, Math.ceil(v / passo));
    return { max: passo * n, marcas: Array.from({ length: n + 1 }, (_, i) => passo * i) };
  }

  // ---------- partes comuns
  const cabecalhoSlide = (titulo) => P.retangulo({ x: ML, y: 0.4, w: 0.55, h: 0.07, fundo: C.azul })
    + P.texto({ x: ML, y: 0.6, w: LARGURA, h: 1.0, texto: titulo, tamanho: 26, negrito: true, cor: C.marinhoEscuro });
  const rodape = (d, pagina) => P.linha({ x1: ML, y1: 6.95, x2: ML + LARGURA, y2: 6.95 })
    + P.texto({ x: ML, y: 7.02, w: 9, h: 0.3, texto: `Cadastro ${d.ano} · ${d.escopo}`, tamanho: 11, cor: C.suave })
    + P.texto({ x: ML + LARGURA - 1, y: 7.02, w: 1, h: 0.3, texto: String(pagina), tamanho: 11, cor: C.suave, alinhar: 'dir' });

  // frases com barra lateral azul; devolve { xml, fim } (fim = y logo abaixo)
  function destaquesBloco(x, y, w, frases, { tamanho = 14, cor = C.azul } = {}) {
    let atual = y, xml = '';
    for (const f of frases) {
      const linhas = Math.max(1, Math.ceil(f.length / (((w - 0.2) * FRASE_POR_POLEGADA * 14) / tamanho)));
      const h = linhas * tamanho * 0.0175 + 0.08;
      xml += P.retangulo({ x, y: atual, w: 0.06, h, fundo: cor });
      xml += P.texto({ x: x + 0.2, y: atual, w: w - 0.2, h, texto: f, tamanho, ancora: 'meio' });
      atual += h + 0.22;
    }
    return { xml, fim: atual };
  }

  function indicadorCartao({ x, y, w, h = 1.45, valor, rotulo, detalhe = '', corDetalhe = C.suave }) {
    return P.retangulo({ x, y, w, h, fundo: C.fundo, raio: 0.08 })
      + P.texto({ x: x + 0.2, y: y + 0.12, w: w - 0.4, h: 0.7, texto: String(valor), tamanho: 32, negrito: true, cor: C.marinhoEscuro, ancora: 'meio' })
      + P.texto({ x: x + 0.2, y: y + 0.8, w: w - 0.4, h: 0.28, texto: rotulo, tamanho: 13, cor: C.suave })
      + (detalhe ? P.texto({ x: x + 0.2, y: y + 1.08, w: w - 0.4, h: 0.28, texto: detalhe, tamanho: 12, negrito: true, cor: corDetalhe }) : '');
  }

  const legenda = (x, y, itens) => {
    let atual = x, xml = '';
    for (const [rotulo, cor, tracejada] of itens) {
      xml += tracejada
        ? P.linha({ x1: atual, y1: y + 0.14, x2: atual + 0.35, y2: y + 0.14, cor, largura: 2.5, tracejado: true })
        : P.retangulo({ x: atual, y: y + 0.07, w: 0.35, h: 0.14, fundo: cor });
      xml += P.texto({ x: atual + 0.45, y, w: 3.2, h: 0.28, texto: rotulo, tamanho: 12, cor: C.suave, ancora: 'meio' });
      atual += 0.45 + rotulo.length * 0.085 + 0.4;
    }
    return xml;
  };

  // ---------- gráficos
  function graficoLinha({ x, y, w, h, series, sufixo = '' }) {
    const eixoW = 0.6, rodapeH = 0.35, topo = 0.45;
    const px = x + eixoW, pw = w - eixoW - 0.15, py = y + topo, ph = h - topo - rodapeH;
    const maior = Math.max(...series.flatMap((s) => s.pontos.map((p) => p.valor)));
    const e = eixo(maior);
    let xml = '';
    xml += legenda(x, y, [[series[0].legenda, C.marinho, false], ...(series[1] ? [[series[1].legenda, C.cinza, true]] : [])]);
    for (const m of e.marcas) {
      const yy = py + ph - (m / e.max) * ph;
      xml += P.linha({ x1: px, y1: yy, x2: px + pw, y2: yy, cor: C.linha });
      xml += P.texto({ x, y: yy - 0.13, w: eixoW - 0.1, h: 0.26, texto: String(m) + sufixo, tamanho: 11, cor: C.suave, alinhar: 'dir', ancora: 'meio' });
    }
    const n = series[0].pontos.length;
    const reduz = (pontos) => {
      const passo = Math.max(1, Math.ceil(pontos.length / 110));
      return pontos.filter((_, i) => i % passo === 0 || i === pontos.length - 1);
    };
    const coordenadas = (pontos) => {
      const base = reduz(pontos.map((p, i) => ({ ...p, i })));
      return base.map((p) => [n > 1 ? p.i / (n - 1) : 0.5, 1 - p.valor / e.max]);
    };
    // rótulos do eixo horizontal: até 6, igualmente espaçados (dia/mês)
    const qtd = Math.min(6, n);
    for (let k = 0; k < qtd; k++) {
      const i = qtd === 1 ? 0 : Math.round((k * (n - 1)) / (qtd - 1));
      const cx = px + (n > 1 ? i / (n - 1) : 0.5) * pw;
      xml += P.texto({ x: cx - 0.5, y: py + ph + 0.08, w: 1, h: 0.26, texto: series[0].pontos[i].rotulo.slice(0, 5), tamanho: 11, cor: C.suave, alinhar: 'centro' });
    }
    series.slice().reverse().forEach((s, idx) => {
      const principal = idx === series.length - 1;
      const pts = coordenadas(s.pontos);
      if (pts.length > 1) xml += P.poligonal({ x: px, y: py, w: pw, h: ph, pontos: pts, cor: principal ? C.marinho : C.cinza, largura: principal ? 3 : 2, tracejado: !principal });
    });
    const ultimo = series[0].pontos[n - 1].valor;
    const ux = px + (n > 1 ? 1 : 0.5) * pw, uy = py + ph - (ultimo / e.max) * ph;
    xml += P.elipse({ x: ux - 0.09, y: uy - 0.09, w: 0.18, h: 0.18, fundo: C.marinho, borda: C.branco });
    xml += P.texto({ x: ux - 1.4, y: uy - 0.42, w: 1.3, h: 0.3, texto: ultimo + sufixo, tamanho: 13, negrito: true, cor: C.marinho, alinhar: 'dir' });
    return xml;
  }

  // barras horizontais: itens [{ rotulo, valor, cor }]; valor também aparece ao lado da barra
  function graficoBarras({ x, y, w, itens, max, rotuloW = 2.6, linhaH = 0.46, sufixo = '', tamanho = 13, maxChars = 30 }) {
    const barraW = w - rotuloW - 0.9;
    const escala = max || Math.max(1, ...itens.map((i) => i.valor));
    return itens.map((it, k) => {
      const yy = y + k * linhaH;
      const larg = Math.max(it.valor > 0 ? 0.04 : 0, (it.valor / escala) * barraW);
      return P.texto({ x, y: yy, w: rotuloW - 0.15, h: linhaH, texto: cortar(it.rotulo, maxChars), tamanho, alinhar: 'dir', ancora: 'meio' })
        + (larg > 0 ? P.retangulo({ x: x + rotuloW, y: yy + linhaH * 0.2, w: larg, h: linhaH * 0.6, fundo: it.cor }) : '')
        + P.texto({ x: x + rotuloW + larg + 0.1, y: yy, w: 0.8, h: linhaH, texto: it.valor + sufixo, tamanho, negrito: true, cor: C.marinhoEscuro, ancora: 'meio' });
    }).join('');
  }

  // barras empilhadas: itens [{ rotulo, partes: [{ valor, cor }] }]
  function graficoEmpilhado({ x, y, w, itens, linhaH = 0.46, rotuloW = 3.2 }) {
    const barraW = w - rotuloW - 0.9;
    const maior = Math.max(1, ...itens.map((i) => i.partes.reduce((s, p) => s + p.valor, 0)));
    return itens.map((it, k) => {
      const yy = y + k * linhaH;
      let ox = x + rotuloW, xml = P.texto({ x, y: yy, w: rotuloW - 0.15, h: linhaH, texto: cortar(it.rotulo, 34), tamanho: 13, alinhar: 'dir', ancora: 'meio' });
      for (const p of it.partes) {
        const larg = (p.valor / maior) * barraW;
        if (larg > 0) xml += P.retangulo({ x: ox, y: yy + linhaH * 0.2, w: larg, h: linhaH * 0.6, fundo: p.cor });
        ox += larg;
      }
      const total = it.partes.reduce((s, p) => s + p.valor, 0);
      return xml + P.texto({ x: ox + 0.1, y: yy, w: 0.8, h: linhaH, texto: String(total), tamanho: 13, negrito: true, cor: C.marinhoEscuro, ancora: 'meio' });
    }).join('');
  }

  function tabela({ x, y, colunas, linhas, linhaH = 0.42 }) {
    const largura = colunas.reduce((s, c) => s + c.w, 0);
    let xml = '', cx = x;
    for (const c of colunas) {
      xml += P.texto({ x: cx, y, w: c.w - 0.1, h: 0.34, texto: c.titulo, tamanho: 12, negrito: true, cor: C.suave, alinhar: c.alinhar || 'esq', ancora: 'meio' });
      cx += c.w;
    }
    xml += P.linha({ x1: x, y1: y + 0.38, x2: x + largura, y2: y + 0.38, cor: C.azulClaro });
    linhas.forEach((l, k) => {
      const yy = y + 0.42 + k * linhaH;
      let ox = x;
      colunas.forEach((c, j) => {
        xml += P.texto({ x: ox, y: yy, w: c.w - 0.1, h: linhaH, texto: String(l[j]), tamanho: 13, negrito: j === 0, alinhar: c.alinhar || 'esq', ancora: 'meio' });
        ox += c.w;
      });
      xml += P.linha({ x1: x, y1: yy + linhaH, x2: x + largura, y2: yy + linhaH });
    });
    return xml;
  }

  // ---------- slides: cada um devolve { xml, comLogo }
  const comoSlide = (formas, extra = {}) => ({ xml: P.slide(formas, extra.fundo), comLogo: !!extra.comLogo });

  // ---------- slide por regional (layout do arquivo "Composição das regionais"): duas colunas numeradas e total de casas
  const LINHA_H = 0.33;
  const LINHAS_POR_SLIDE = 16;
  const ehExterior = (r) => /^EXTERIOR\b/i.test(r.nome);

  // um grupo por regional; as regionais do exterior entram juntas num só grupo, com uma faixa por país
  function gruposDeRegionais(d) {
    const ordenadas = [...d.regionais].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
    const grupos = ordenadas.filter((r) => !ehExterior(r)).map((r) => ({ rotulo: 'REGIONAL', nome: r.nome, secoes: [{ nome: null, r }] }));
    const exterior = ordenadas.filter(ehExterior);
    if (exterior.length) grupos.push({ rotulo: '', nome: 'EXTERIOR', secoes: exterior.map((r) => ({ nome: r.nome.replace(/^EXTERIOR\s*[-–]\s*/i, ''), r })) });
    return grupos;
  }

  function paginasPorRegional(d) {
    const paginas = [];
    for (const grupo of gruposDeRegionais(d)) {
      let ni = 0, ns = 0;
      const linhas = [];
      for (const { nome, r } of grupo.secoes) {
        const n = Math.max(r.integradasNomes.length, r.inscritasNomes.length);
        if (!n) continue;
        if (nome) linhas.push({ secao: nome });
        for (let k = 0; k < n; k++) {
          linhas.push({
            esq: r.integradasNomes[k] ? { n: (ni += 1), nome: r.integradasNomes[k] } : null,
            dir: r.inscritasNomes[k] ? { n: (ns += 1), nome: r.inscritasNomes[k] } : null,
          });
        }
      }
      const integradas = ni, inscritas = ns;
      const pendentes = grupo.secoes.reduce((s, { r }) => s + r.pendentes, 0);
      const total = Math.max(1, Math.ceil(linhas.length / LINHAS_POR_SLIDE));
      for (let k = 0; k < total; k++) {
        paginas.push({
          rotulo: grupo.rotulo, nome: grupo.nome, parte: total > 1 ? `${k + 1} de ${total}` : '',
          integradas, inscritas, casas: integradas + inscritas, pendentes,
          linhas: linhas.slice(k * LINHAS_POR_SLIDE, (k + 1) * LINHAS_POR_SLIDE),
        });
      }
    }
    return paginas;
  }

  const SLIDES = {
    capa: {
      nome: 'Capa',
      padrao: true,
      montar: (d) => {
        const larguraLogo = 2.6, alturaLogo = (larguraLogo * AEE.LOGO.altura) / AEE.LOGO.largura;
        const caixaH = alturaLogo + 0.5, caixaX = 9.55, caixaY = (7.5 - caixaH) / 2;
        return comoSlide(
          P.texto({ x: 0.9, y: 0.9, w: 8, h: 0.4, texto: 'CADASTRO ANUAL DOS CENTROS', tamanho: 14, negrito: true, cor: 'A9BFD6' })
          + P.texto({ x: 0.9, y: 2.2, w: 8.2, h: 2.2, texto: `Panorama do\ncadastro ${d.ano}`, tamanho: 48, negrito: true, cor: C.branco, ancora: 'meio' })
          + P.retangulo({ x: 0.9, y: 4.6, w: 0.9, h: 0.08, fundo: C.azul })
          + P.texto({ x: 0.9, y: 4.9, w: 8.2, h: 0.5, texto: `${d.escopo} · ${d.periodo}`, tamanho: 20, cor: 'CFDCEA' })
          + P.texto({ x: 0.9, y: 5.45, w: 8.2, h: 0.4, texto: `Gerado em ${d.geradoEm}`, tamanho: 14, cor: 'A9BFD6' })
          + P.retangulo({ x: caixaX, y: caixaY, w: 3.2, h: caixaH, fundo: C.branco, raio: 0.06 })
          + P.imagem({ x: caixaX + (3.2 - larguraLogo) / 2, y: caixaY + 0.25, w: larguraLogo, h: alturaLogo, descricao: 'Logo da Aliança Espírita Evangélica' }),
          { fundo: C.marinho, comLogo: true });
      },
    },

    resumo: {
      nome: 'Resumo executivo',
      padrao: false,
      montar: (d, t, pagina) => {
        const i = d.indicadores;
        const delta = (item, melhorSobe, unidade = '') => {
          if (item.anterior === null) return ['', C.suave];
          const dif = item.valor - item.anterior;
          const bom = dif === 0 ? null : (dif > 0) === melhorSobe;
          return [`${sinal(dif)}${unidade} vs ano anterior`, bom === null ? C.suave : bom ? C.bom : C.atencao];
        };
        const [dc, cc] = delta(i.concluidas, true);
        const [dp, cp] = delta(i.pendentes, false);
        const [dpc, cpc] = delta(i.percentual, true, ' pontos');
        const w = 2.85, gap = (LARGURA - 4 * w) / 3;
        const cartoes = [
          { valor: i.concluidas.valor, rotulo: 'Revisões concluídas', detalhe: dc, corDetalhe: cc },
          { valor: i.pendentes.valor, rotulo: 'Revisões pendentes', detalhe: dp, corDetalhe: cp },
          { valor: i.percentual.valor + '%', rotulo: 'Concluído', detalhe: dpc, corDetalhe: cpc },
          { valor: i.total.valor, rotulo: 'Centros ativos', detalhe: d.regional ? d.regional : `${d.regionais.length} regionais` },
        ].map((c, k) => indicadorCartao({ x: ML + k * (w + gap), y: 1.85, w, ...c })).join('');
        const colunas = t.resumo.map((f, k) => {
          const cw = (LARGURA - 2 * 0.35) / 3;
          return destaquesBloco(ML + k * (cw + 0.35), 4.25, cw, [f], { tamanho: 16 }).xml;
        }).join('');
        return comoSlide(cabecalhoSlide(t.tituloResumo) + cartoes
          + P.texto({ x: ML, y: 3.75, w: 4, h: 0.3, texto: 'DESTAQUES', tamanho: 12, negrito: true, cor: C.suave }) + colunas + rodape(d, pagina));
      },
    },

    evolucao: {
      nome: 'Evolução das entregas',
      padrao: false,
      montar: (d, t, pagina) => {
        const [atual, ant] = d.evolucao.series;
        const series = [{ ...atual, legenda: `${d.ano}` }, ...(ant ? [{ ...ant, legenda: `${d.ano - 1}` }] : [])];
        return comoSlide(cabecalhoSlide(t.tituloEvolucao)
          + graficoLinha({ x: ML, y: 1.85, w: 8.6, h: 4.9, series })
          + destaquesBloco(9.7, 2.3, 3.0, t.evolucao.length ? t.evolucao : ['Sem entregas no período.'], { tamanho: 15 }).xml
          + rodape(d, pagina));
      },
    },

    adesao: {
      nome: 'Adesão',
      padrao: false,
      montar: (d, t, pagina) => {
        const a = d.adesao;
        const segmentos = [
          { rotulo: 'Integradas', valor: a.integradas, cor: C.marinho },
          { rotulo: 'Inscritas', valor: a.inscritas, cor: C.azulClaro },
          { rotulo: 'Pendentes', valor: a.pendentes, cor: C.atencao },
        ];
        const total = d.indicadores.total.valor;
        const tam = 3.6, rx = 1.0, ry = 2.2;
        const itens = segmentos.map((s, k) => P.retangulo({ x: 5.1, y: 3.1 + k * 0.6, w: 0.22, h: 0.22, fundo: s.cor })
          + P.texto({ x: 5.45, y: 3.0 + k * 0.6, w: 2.4, h: 0.42, texto: `${s.rotulo}  ${s.valor}`, tamanho: 16, ancora: 'meio' })).join('');
        const cartoes = [['Falta responder', a.faltaResponder, C.atencao], ['Aguardam análise', a.aguardaAnalise, C.marinho], ['Análise finalizada', a.finalizada, C.bom]]
          .map(([rotulo, valor, cor], k) => P.retangulo({ x: 8.3, y: 2.2 + k * 1.5, w: 4.4, h: 1.3, fundo: C.fundo, raio: 0.08 })
            + P.retangulo({ x: 8.3, y: 2.2 + k * 1.5, w: 0.09, h: 1.3, fundo: cor })
            + P.texto({ x: 8.65, y: 2.2 + k * 1.5, w: 1.5, h: 1.3, texto: String(valor), tamanho: 34, negrito: true, cor: C.marinhoEscuro, ancora: 'meio' })
            + P.texto({ x: 10.0, y: 2.2 + k * 1.5, w: 2.6, h: 1.3, texto: rotulo, tamanho: 15, cor: C.suave, ancora: 'meio' })).join('');
        return comoSlide(cabecalhoSlide(t.tituloAdesao)
          + P.rosca({ x: rx, y: ry, tamanho: tam, segmentos, espessura: 0.6 })
          + P.texto({ x: rx, y: ry + tam / 2 - 0.5, w: tam, h: 0.7, texto: total ? Math.round((a.integradas / total) * 100) + '%' : '0%', tamanho: 36, negrito: true, cor: C.marinhoEscuro, alinhar: 'centro', ancora: 'meio' })
          + P.texto({ x: rx, y: ry + tam / 2 + 0.2, w: tam, h: 0.3, texto: 'integradas', tamanho: 13, cor: C.suave, alinhar: 'centro' })
          + itens + cartoes + rodape(d, pagina));
      },
    },

    ranking: {
      nome: 'Ranking das regionais',
      padrao: false,
      disponivel: (d) => d.regionais.length >= 2,
      montar: (d, t, pagina) => {
        const o = t.ordenadas;
        const mostrar = o.length > 12 ? [...o.slice(0, 6), ...o.slice(-6)] : o;
        const cor = (r, k) => (r.percentual < 50 ? C.atencao : k < 3 ? C.marinho : C.azulClaro);
        const itens = mostrar.map((r) => ({ rotulo: r.nome, valor: r.percentual, cor: cor(r, o.indexOf(r)) }));
        return comoSlide(cabecalhoSlide(t.tituloRanking)
          + legenda(ML, 1.75, [['Três melhores', C.marinho], ['Demais', C.azulClaro], ['Abaixo de 50%', C.atencao]])
          + graficoBarras({ x: ML, y: 2.2, w: 8.8, itens, max: 100, sufixo: '%', linhaH: mostrar.length > 9 ? 0.34 : 0.42, tamanho: 12 })
          + (o.length > 12 ? P.texto({ x: ML, y: 6.55, w: 8.8, h: 0.3, texto: `${o.length} regionais no total: as 6 primeiras e as 6 últimas.`, tamanho: 11, cor: C.suave }) : '')
          + destaquesBloco(9.7, 2.3, 3.0, t.ranking, { tamanho: 15 }).xml + rodape(d, pagina));
      },
    },

    atencao: {
      nome: 'Regionais que pedem atenção',
      padrao: false,
      disponivel: (d, t) => !d.regional && t.semResposta.length > 0,
      montar: (d, t, pagina) => {
        const linhas = t.semResposta.slice(0, 10).map((r) => [r.nome, r.centros, r.semResposta, r.percentual + '%']);
        return comoSlide(cabecalhoSlide(t.tituloAtencao)
          + tabela({ x: ML, y: 1.95, linhas, colunas: [{ titulo: 'Regional', w: 3.8 }, { titulo: 'Centros', w: 1.4, alinhar: 'dir' }, { titulo: 'Sem resposta', w: 1.8, alinhar: 'dir' }, { titulo: 'Concluído', w: 1.6, alinhar: 'dir' }] })
          + (t.semResposta.length > 10 ? P.texto({ x: ML, y: 6.63, w: 8.6, h: 0.28, texto: `E mais ${t.semResposta.length - 10} regionais com centros sem resposta.`, tamanho: 11, cor: C.suave }) : '')
          + destaquesBloco(9.7, 2.3, 3.0, t.atencao, { tamanho: 15, cor: C.atencao }).xml + rodape(d, pagina));
      },
    },

    composicao: {
      nome: 'Composição das regionais (resumo)',
      padrao: true,
      disponivel: (d) => !d.regional && d.regionais.length >= 2,
      montar: (d, t, pagina, grupo = 0, grupos = 1) => {
        const todas = [...d.regionais].sort((a, b) => b.centros - a.centros || a.nome.localeCompare(b.nome, 'pt-BR'));
        const parte = todas.slice(grupo * 10, grupo * 10 + 10);
        const itens = parte.map((r) => ({ rotulo: r.nome, partes: [{ valor: r.integradas, cor: C.marinho }, { valor: r.inscritas, cor: C.azulClaro }, { valor: r.pendentes, cor: C.atencao }] }));
        return comoSlide(cabecalhoSlide(grupo === 0 ? t.tituloComposicao : `Composição das regionais (${grupo + 1} de ${grupos})`)
          + legenda(ML, 1.75, [['Integradas', C.marinho], ['Inscritas', C.azulClaro], ['Pendentes', C.atencao]])
          + graficoEmpilhado({ x: ML, y: 2.2, w: LARGURA, itens, linhaH: 0.45 }) + rodape(d, pagina));
      },
      quantidade: (d) => Math.max(1, Math.ceil(d.regionais.length / 10)),
    },

    trabalhos: {
      nome: 'Trabalhos oferecidos pelas casas',
      padrao: true,
      disponivel: (d, t) => d.nEntregas >= 5 && !!t.tituloTrabalhos,
      montar: (d, t, pagina) => {
        const ordenados = [...d.trabalhos].sort((a, b) => b[2] - a[2] || a[0].localeCompare(b[0], 'pt-BR'));
        const menos = new Set(ordenados.slice(-3).map((l) => l[0]));
        const itens = ordenados.map((l) => ({ rotulo: l[0], valor: l[2], cor: menos.has(l[0]) ? C.atencao : C.marinho }));
        const linhaH = Math.min(0.5, 4.15 / itens.length);
        return comoSlide(cabecalhoSlide(t.tituloTrabalhos)
          + legenda(ML, 1.75, [['Trabalhos mais oferecidos', C.marinho], ['Os três menos oferecidos', C.atencao]])
          + graficoBarras({ x: ML, y: 2.2, w: 8.4, itens, max: 100, sufixo: '%', linhaH, rotuloW: 3.9, tamanho: 14, maxChars: 40 })
          + destaquesBloco(9.7, 2.3, 3.0, t.trabalhos, { tamanho: 15, cor: C.atencao }).xml
          + P.texto({ x: ML, y: 6.6, w: 8.4, h: 0.28, texto: `Percentual das ${d.nEntregas} casas que concluíram a revisão no período.`, tamanho: 11, cor: C.suave })
          + rodape(d, pagina));
      },
    },

    acessibilidade: {
      nome: 'Acessibilidade das casas',
      padrao: false,
      disponivel: (d) => d.nEntregas >= 5,
      montar: (d, t, pagina) => {
        const itens = d.acessibilidade.map((l) => ({ rotulo: l[0], valor: l[2], cor: C.azulClaro }));
        return comoSlide(cabecalhoSlide('Acessibilidade das casas')
          + graficoBarras({ x: ML, y: 2.0, w: 9.5, itens, max: 100, sufixo: '%', linhaH: 0.6, rotuloW: 4.0, tamanho: 15, maxChars: 40 })
          + rodape(d, pagina));
      },
    },

    porRegional: {
      nome: 'Composição de cada regional (lista de centros)',
      padrao: true,
      disponivel: (d) => !d.regional && d.regionais.length >= 2,
      quantidade: (d) => paginasPorRegional(d).length,
      montar: (d, t, pagina, indice) => {
        const pg = paginasPorRegional(d)[indice];
        const LATERAL = 3.1, colW = 4.75, x1 = 3.45, x2 = x1 + colW + 0.25, y0 = 1.6;
        const CLARO = '6B8CB0';
        const porcento = (n) => (pg.casas ? Math.round((n / pg.casas) * 100) : 0);
        const tamNome = pg.nome.length > 18 ? 18 : pg.nome.length > 12 ? 22 : 28;
        const anel = 2.2, ax = (LATERAL - anel) / 2;
        let xml = P.retangulo({ x: 0, y: 0, w: LATERAL, h: 7.5, fundo: C.marinho })
          + (pg.rotulo ? P.texto({ x: 0.4, y: 0.55, w: 2.4, h: 0.3, texto: pg.rotulo, tamanho: 12, negrito: true, cor: 'A9BFD6' }) : '')
          + P.texto({ x: 0.4, y: 0.85, w: 2.4, h: 1.1, texto: pg.nome, tamanho: tamNome, negrito: true, cor: C.branco })
          + (pg.parte ? P.texto({ x: 0.4, y: 1.95, w: 2.4, h: 0.3, texto: `Continuação · ${pg.parte}`, tamanho: 11, cor: 'A9BFD6' }) : '')
          + P.rosca({ x: ax, y: 2.55, tamanho: anel, segmentos: [{ valor: pg.integradas, cor: C.branco }, { valor: pg.inscritas, cor: CLARO }], espessura: 0.42, fundoTrilha: CLARO })
          + P.texto({ x: ax, y: 2.55 + anel / 2 - 0.5, w: anel, h: 0.7, texto: String(pg.casas), tamanho: 36, negrito: true, cor: C.branco, alinhar: 'centro', ancora: 'meio' })
          + P.texto({ x: ax, y: 2.55 + anel / 2 + 0.18, w: anel, h: 0.3, texto: pg.casas === 1 ? 'casa' : 'casas', tamanho: 13, cor: 'A9BFD6', alinhar: 'centro' });
        [['Integradas', pg.integradas, C.branco], ['Inscritas', pg.inscritas, CLARO]].forEach(([rotulo, n, cor], k) => {
          const y = 5.3 + k * 0.45;
          xml += P.retangulo({ x: 0.4, y: y + 0.09, w: 0.2, h: 0.2, fundo: cor })
            + P.texto({ x: 0.75, y, w: 1.3, h: 0.38, texto: rotulo, tamanho: 14, cor: C.branco, ancora: 'meio' })
            + P.texto({ x: 1.85, y, w: 1.0, h: 0.38, texto: `${n} · ${porcento(n)}%`, tamanho: 14, negrito: true, cor: C.branco, alinhar: 'dir', ancora: 'meio' });
        });
        if (pg.pendentes) xml += P.texto({ x: 0.4, y: 6.75, w: 2.4, h: 0.5, texto: `${pg.pendentes} ${pg.pendentes === 1 ? 'casa pendente, não listada' : 'casas pendentes, não listadas'}`, tamanho: 11, cor: 'A9BFD6' });
        for (const [x, rotulo, n, cor] of [[x1, pg.integradas === 1 ? 'Integrada' : 'Integradas', pg.integradas, C.marinho], [x2, pg.inscritas === 1 ? 'Inscrita' : 'Inscritas', pg.inscritas, CLARO]]) {
          const larg = String(n).length * 0.3 + 0.15;
          xml += P.texto({ x, y: 0.5, w: larg, h: 0.8, texto: String(n), tamanho: 38, negrito: true, cor: C.marinhoEscuro, ancora: 'meio' })
            + P.texto({ x: x + larg, y: 0.5, w: colW - larg, h: 0.8, texto: rotulo, tamanho: 16, cor: C.suave, ancora: 'meio' })
            + P.linha({ x1: x, y1: 1.4, x2: x + colW, y2: 1.4, cor, largura: 2.5 });
        }
        pg.linhas.forEach((l, k) => {
          const y = y0 + k * LINHA_H;
          if (l.secao) {
            xml += P.texto({ x: x1, y, w: x2 + colW - x1, h: LINHA_H, texto: l.secao, tamanho: 13, negrito: true, cor: C.marinhoEscuro, ancora: 'meio', fundo: C.linha, margem: 0.1 });
            return;
          }
          for (const [x, item, cor] of [[x1, l.esq, C.marinho], [x2, l.dir, CLARO]]) {
            if (!item) continue;
            xml += P.elipse({ x: x + 0.04, y: y + LINHA_H / 2 - 0.045, w: 0.09, h: 0.09, fundo: cor })
              + P.texto({ x: x + 0.25, y, w: colW - 0.3, h: LINHA_H, texto: cortar(item.nome, 58), tamanho: item.nome.length > 40 ? 13 : 15, ancora: 'meio' });
          }
        });
        return comoSlide(xml);
      },
    },

    encerramento: {
      nome: 'Encerramento',
      padrao: true,
      montar: (d) => {
        const larguraLogo = 1.8, alturaLogo = (larguraLogo * AEE.LOGO.altura) / AEE.LOGO.largura;
        const notas = [
          { t: 'Sobre estes dados', tamanho: 26, negrito: true, cor: C.marinhoEscuro, depois: 16 },
          { t: `Fonte: cadastro anual dos centros da Aliança Espírita Evangélica, ${d.escopo.toLowerCase() === 'todas as regionais' ? 'todas as regionais' : 'regional ' + d.escopo}.`, depois: 10 },
          { t: `Período: ${d.periodo}. Gerado em ${d.geradoEm}.`, depois: 10 },
          { t: 'Revisão concluída: a entrega mais recente de cada centro dentro do período.', depois: 10 },
          { t: 'Comparação com o ano anterior: o mesmo trecho do período, um ano antes.', depois: 10 },
          { t: 'Centros ativos: casas com situação cadastral ativa na data de geração.', depois: 10 },
          ...(d.semComparacao ? [{ t: 'Sem comparação com o ano anterior: o ano anterior tem poucos cadastros convertidos para este sistema.', cor: C.suave }] : []),
        ];
        return comoSlide(
          P.retangulo({ x: ML, y: 0.4, w: 0.55, h: 0.07, fundo: C.azul })
          + P.texto({ x: ML, y: 0.9, w: 8.5, h: 5, texto: notas, tamanho: 16, cor: C.texto })
          + P.imagem({ x: 10.3, y: 2.6, w: larguraLogo, h: alturaLogo, descricao: 'Logo da Aliança Espírita Evangélica' }), { comLogo: true });
      },
    },
  };

  // composição das regionais primeiro: é o que se projeta na AGI; o andamento do cadastro vem depois e fica desmarcado
  const ORDEM = ['capa', 'composicao', 'porRegional', 'trabalhos', 'acessibilidade', 'resumo', 'evolucao', 'adesao', 'ranking', 'atencao', 'encerramento'];

  // slides que fazem sentido para estes dados: [{ id, nome, opcional, quantidade }]
  AEE.slidesDaApresentacao = function (d) {
    const t = AEE.destaques(d);
    return ORDEM.filter((id) => !SLIDES[id].disponivel || SLIDES[id].disponivel(d, t))
      .map((id) => ({ id, nome: SLIDES[id].nome, padrao: SLIDES[id].padrao !== false, quantidade: SLIDES[id].quantidade ? SLIDES[id].quantidade(d) : 1 }));
  };

  // monta o arquivo .pptx com os slides escolhidos (ids), na ordem fixa
  AEE.criarApresentacao = function (d, ids) {
    const t = AEE.destaques(d);
    const escolhidos = ORDEM.filter((id) => ids.includes(id) && (!SLIDES[id].disponivel || SLIDES[id].disponivel(d, t)));
    const slides = [];
    for (const id of escolhidos) {
      const def = SLIDES[id];
      const n = def.quantidade ? def.quantidade(d) : 1;
      for (let k = 0; k < n; k++) slides.push(def.montar(d, t, slides.length + 1, k, n));
    }
    return AEE.pptx.empacotar(slides, { titulo: `Cadastro ${d.ano} · ${d.escopo}` });
  };
