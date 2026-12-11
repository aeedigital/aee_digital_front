import { AEE } from '../aee.js';
  const CAB = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
  const NS_A = 'http://schemas.openxmlformats.org/drawingml/2006/main';
  const NS_R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const NS_P = 'http://schemas.openxmlformats.org/presentationml/2006/main';
  const REL = 'http://schemas.openxmlformats.org/package/2006/relationships';
  const CT = 'application/vnd.openxmlformats-officedocument.presentationml';
  const EMU = 914400; // por polegada; slide 13,333 x 7,5 pol (16:9)
  const emu = (pol) => Math.round(pol * EMU);
  const esc = (s) => String(s)
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

  const CORES = {
    marinho: '1B3A5C', marinhoEscuro: '12293F', azul: '1C64FE', azulClaro: 'B9C6D6', fundo: 'F4F6FB',
    texto: '1B2433', suave: '64748B', linha: 'E8ECF3', cinza: '9AA7B8', atencao: 'E0912F', bom: '0F7B4A', branco: 'FFFFFF',
  };

  let id = 1;
  const novoId = () => (id += 1);
  const preenchimento = (cor) => (cor ? `<a:solidFill><a:srgbClr val="${cor}"/></a:solidFill>` : '<a:noFill/>');
  const contorno = (cor, largura = 1, extra = '') => (cor
    ? `<a:ln w="${Math.round(largura * 12700)}" cap="rnd">${preenchimento(cor)}${extra}<a:round/></a:ln>` : '<a:ln><a:noFill/></a:ln>');
  const posicao = ({ x, y, w, h }) => `<a:xfrm><a:off x="${emu(x)}" y="${emu(y)}"/><a:ext cx="${emu(w)}" cy="${emu(h)}"/></a:xfrm>`;
  const ANCORAS = { topo: 't', meio: 'ctr', base: 'b' };
  const ALINHAMENTOS = { esq: 'l', centro: 'ctr', dir: 'r' };
  const RETANGULO = '<a:prstGeom prst="rect"><a:avLst/></a:prstGeom>';
  const arredondado = (raio) => `<a:prstGeom prst="roundRect"><a:avLst><a:gd name="adj" fmla="val ${Math.round(raio * 100000)}"/></a:avLst></a:prstGeom>`;

  // parágrafos: texto simples (\n separa parágrafos) ou lista de { t, tamanho, cor, negrito, depois }
  function corpoTexto(conteudo, padrao) {
    const lista = Array.isArray(conteudo) ? conteudo : String(conteudo).split('\n').map((t) => ({ t }));
    return lista.map((p) => {
      const o = { ...padrao, ...p };
      const entre = o.entre ? `<a:lnSpc><a:spcPct val="${Math.round(o.entre * 1000)}"/></a:lnSpc>` : '';
      const depois = o.depois ? `<a:spcAft><a:spcPts val="${Math.round(o.depois * 100)}"/></a:spcAft>` : '';
      return `<a:p><a:pPr algn="${ALINHAMENTOS[o.alinhar] || 'l'}">${entre}${depois}</a:pPr>`
        + `<a:r><a:rPr lang="pt-BR" sz="${Math.round(o.tamanho * 100)}" b="${o.negrito ? 1 : 0}" dirty="0">${preenchimento(o.cor)}`
        + '<a:latin typeface="Calibri"/><a:cs typeface="Calibri"/></a:rPr>'
        + `<a:t>${esc(o.t)}</a:t></a:r></a:p>`;
    }).join('');
  }

  const forma = ({ x, y, w, h, geometria = RETANGULO, fundo = null, borda = null, nome = 'Forma', texto: t = null }) => {
    const n = novoId();
    const m = t ? emu(t.margem || 0) : 0;
    const corpo = t
      ? `<p:txBody><a:bodyPr wrap="square" lIns="${m}" tIns="${m}" rIns="${m}" bIns="${m}" anchor="${ANCORAS[t.ancora] || 't'}"><a:noAutofit/></a:bodyPr><a:lstStyle/>${corpoTexto(t.conteudo, { tamanho: t.tamanho, cor: t.cor, negrito: t.negrito, alinhar: t.alinhar, entre: t.entre })}</p:txBody>`
      : '<p:txBody><a:bodyPr/><a:lstStyle/><a:p><a:endParaRPr lang="pt-BR"/></a:p></p:txBody>';
    return `<p:sp><p:nvSpPr><p:cNvPr id="${n}" name="${nome} ${n}"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr><p:spPr>${posicao({ x, y, w, h })}${geometria}${preenchimento(fundo)}${contorno(borda)}</p:spPr>${corpo}</p:sp>`;
  };

  const retangulo = ({ x, y, w, h, fundo = null, borda = null, raio = 0 }) => forma({
    x, y, w, h, fundo, borda, nome: 'Retângulo', geometria: raio ? arredondado(raio) : RETANGULO,
  });

  // caixa de texto; com fundo/raio vira um cartão
  const texto = ({ x, y, w, h, texto: conteudo, tamanho = 14, cor = CORES.texto, negrito = false, alinhar = 'esq', ancora = 'topo', fundo = null, raio = 0, margem = 0, entre = 0 }) => forma({
    x, y, w, h, fundo, nome: 'Texto', geometria: raio ? arredondado(raio) : RETANGULO,
    texto: { conteudo, tamanho, cor, negrito, alinhar, ancora, margem, entre },
  });

  const elipse = ({ x, y, w, h, fundo, borda = null }) => forma({
    x, y, w, h, fundo, borda, nome: 'Elipse', geometria: '<a:prstGeom prst="ellipse"><a:avLst/></a:prstGeom>',
  });

  const linha = ({ x1, y1, x2, y2, cor = CORES.linha, largura = 1, tracejado = false }) => {
    const n = novoId();
    const inverte = (x2 < x1) !== (y2 < y1) ? ' flipV="1"' : '';
    const traco = tracejado ? '<a:prstDash val="dash"/>' : '';
    return `<p:cxnSp><p:nvCxnSpPr><p:cNvPr id="${n}" name="Linha ${n}"/><p:cNvCxnSpPr/><p:nvPr/></p:nvCxnSpPr><p:spPr><a:xfrm${inverte}><a:off x="${emu(Math.min(x1, x2))}" y="${emu(Math.min(y1, y2))}"/><a:ext cx="${emu(Math.abs(x2 - x1))}" cy="${emu(Math.abs(y2 - y1))}"/></a:xfrm><a:prstGeom prst="line"><a:avLst/></a:prstGeom>${contorno(cor, largura, traco)}</p:spPr></p:cxnSp>`;
  };

  // linha poligonal; pontos em coordenadas 0..1 dentro da caixa (0,0 = canto superior esquerdo)
  const poligonal = ({ x, y, w, h, pontos, cor, largura = 2.5, tracejado = false }) => {
    const n = novoId();
    const W = emu(w), H = emu(h);
    const pt = ([px, py]) => `<a:pt x="${Math.round(px * W)}" y="${Math.round(py * H)}"/>`;
    const caminho = `<a:moveTo>${pt(pontos[0])}</a:moveTo>${pontos.slice(1).map((p) => `<a:lnTo>${pt(p)}</a:lnTo>`).join('')}`;
    const traco = tracejado ? '<a:prstDash val="dash"/>' : '';
    return `<p:sp><p:nvSpPr><p:cNvPr id="${n}" name="Linha do gráfico ${n}"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr><p:spPr>${posicao({ x, y, w, h })}<a:custGeom><a:avLst/><a:gdLst/><a:ahLst/><a:cxnLst/><a:rect l="0" t="0" r="r" b="b"/><a:pathLst><a:path w="${W}" h="${H}" fill="none">${caminho}</a:path></a:pathLst></a:custGeom><a:noFill/>${contorno(cor, largura, traco)}</p:spPr><p:txBody><a:bodyPr/><a:lstStyle/><a:p><a:endParaRPr lang="pt-BR"/></a:p></p:txBody></p:sp>`;
  };

  // rosca: segmentos [{ valor, cor }] a partir do topo, no sentido horário; espessura em polegadas
  const rosca = ({ x, y, tamanho, segmentos, espessura = 0.45, fundoTrilha = CORES.linha }) => {
    const total = segmentos.reduce((s, p) => s + p.valor, 0);
    const adj = Math.round((espessura / tamanho) * 100000);
    const graus = (a) => Math.round((((a % 360) + 360) % 360) * 60000);
    const caixa = { x, y, w: tamanho, h: tamanho };
    const anel = (fundo) => forma({ ...caixa, fundo, nome: 'Rosca', geometria: `<a:prstGeom prst="donut"><a:avLst><a:gd name="adj" fmla="val ${adj}"/></a:avLst></a:prstGeom>` });
    const visiveis = segmentos.filter((s) => s.valor > 0);
    if (!total) return anel(fundoTrilha);
    if (visiveis.length === 1) return anel(visiveis[0].cor);
    let inicio = 270;
    return anel(fundoTrilha) + visiveis.map((s) => {
      const fim = inicio + (s.valor / total) * 360;
      const xml = forma({ ...caixa, fundo: s.cor, nome: 'Fatia', geometria: `<a:prstGeom prst="blockArc"><a:avLst><a:gd name="adj1" fmla="val ${graus(inicio)}"/><a:gd name="adj2" fmla="val ${graus(fim)}"/><a:gd name="adj3" fmla="val ${adj}"/></a:avLst></a:prstGeom>` });
      inicio = fim;
      return xml;
    }).join('');
  };

  const imagem = ({ x, y, w, h, relacao = 'rId2', descricao = '' }) => {
    const n = novoId();
    return `<p:pic><p:nvPicPr><p:cNvPr id="${n}" name="Imagem ${n}" descr="${esc(descricao)}"/><p:cNvPicPr><a:picLocks noChangeAspect="1"/></p:cNvPicPr><p:nvPr/></p:nvPicPr><p:blipFill><a:blip r:embed="${relacao}"/><a:stretch><a:fillRect/></a:stretch></p:blipFill><p:spPr>${posicao({ x, y, w, h })}${RETANGULO}</p:spPr></p:pic>`;
  };

  const slide = (formas, fundo = CORES.branco) => `${CAB}<p:sld xmlns:a="${NS_A}" xmlns:r="${NS_R}" xmlns:p="${NS_P}"><p:cSld><p:bg><p:bgPr>${preenchimento(fundo)}<a:effectLst/></p:bgPr></p:bg><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/>${formas}</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>`;

  const cor = (nome, c) => `<a:${nome}><a:srgbClr val="${c}"/></a:${nome}>`;
  const TEMA = `${CAB}<a:theme xmlns:a="${NS_A}" name="AEE"><a:themeElements><a:clrScheme name="AEE">${cor('dk1', CORES.texto)}${cor('lt1', 'FFFFFF')}${cor('dk2', CORES.marinho)}${cor('lt2', CORES.fundo)}${cor('accent1', CORES.marinho)}${cor('accent2', CORES.azul)}${cor('accent3', CORES.atencao)}${cor('accent4', CORES.azulClaro)}${cor('accent5', CORES.bom)}${cor('accent6', CORES.cinza)}${cor('hlink', CORES.azul)}${cor('folHlink', CORES.suave)}</a:clrScheme><a:fontScheme name="AEE"><a:majorFont><a:latin typeface="Calibri"/><a:ea typeface=""/><a:cs typeface=""/></a:majorFont><a:minorFont><a:latin typeface="Calibri"/><a:ea typeface=""/><a:cs typeface=""/></a:minorFont></a:fontScheme><a:fmtScheme name="AEE"><a:fillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:fillStyleLst><a:lnStyleLst><a:ln w="9525"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln><a:ln w="9525"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln><a:ln w="9525"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln></a:lnStyleLst><a:effectStyleLst><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle></a:effectStyleLst><a:bgFillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:bgFillStyleLst></a:fmtScheme></a:themeElements></a:theme>`;
  const VAZIO = '<p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/></p:spTree>';
  const MESTRE = `${CAB}<p:sldMaster xmlns:a="${NS_A}" xmlns:r="${NS_R}" xmlns:p="${NS_P}"><p:cSld>${VAZIO}</p:cSld><p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/><p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst></p:sldMaster>`;
  const LAYOUT = `${CAB}<p:sldLayout xmlns:a="${NS_A}" xmlns:r="${NS_R}" xmlns:p="${NS_P}" type="blank"><p:cSld name="Em branco">${VAZIO}</p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>`;
  const rels = (lista) => `${CAB}<Relationships xmlns="${REL}">${lista.map(([i, tipo, alvo]) => `<Relationship Id="${i}" Type="${NS_R}/${tipo}" Target="${alvo}"/>`).join('')}</Relationships>`;
  const bytesDoBase64 = (b64) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));

  // monta o arquivo; cada slide é { xml, comLogo } (comLogo: o slide usa a imagem do logo, relação rId2)
  function empacotar(slides, { titulo = 'Apresentação' } = {}) {
    const n = slides.length;
    const seq = (de) => Array.from({ length: n }, (_, i) => i + de);
    const temLogo = slides.some((s) => s.comLogo);
    const tipos = `${CAB}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="jpg" ContentType="image/jpeg"/><Override PartName="/ppt/presentation.xml" ContentType="${CT}.presentation.main+xml"/><Override PartName="/ppt/slideMasters/slideMaster1.xml" ContentType="${CT}.slideMaster+xml"/><Override PartName="/ppt/slideLayouts/slideLayout1.xml" ContentType="${CT}.slideLayout+xml"/><Override PartName="/ppt/theme/theme1.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>${seq(1).map((i) => `<Override PartName="/ppt/slides/slide${i}.xml" ContentType="${CT}.slide+xml"/>`).join('')}</Types>`;
    const nucleo = `${CAB}<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${esc(titulo)}</dc:title><dc:creator>Aliança Espírita Evangélica</dc:creator></cp:coreProperties>`;
    return AEE.zip([
      ['[Content_Types].xml', tipos],
      ['_rels/.rels', `${CAB}<Relationships xmlns="${REL}"><Relationship Id="rId1" Type="${NS_R}/officeDocument" Target="ppt/presentation.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>`],
      ['docProps/core.xml', nucleo],
      ['ppt/presentation.xml', `${CAB}<p:presentation xmlns:a="${NS_A}" xmlns:r="${NS_R}" xmlns:p="${NS_P}"><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst><p:sldIdLst>${seq(1).map((i) => `<p:sldId id="${255 + i}" r:id="rId${i + 1}"/>`).join('')}</p:sldIdLst><p:sldSz cx="${emu(13.333)}" cy="${emu(7.5)}"/><p:notesSz cx="6858000" cy="9144000"/></p:presentation>`],
      ['ppt/_rels/presentation.xml.rels', rels([['rId1', 'slideMaster', 'slideMasters/slideMaster1.xml'], ...seq(1).map((i) => ['rId' + (i + 1), 'slide', `slides/slide${i}.xml`]), ['rId' + (n + 2), 'theme', 'theme/theme1.xml']])],
      ['ppt/slideMasters/slideMaster1.xml', MESTRE],
      ['ppt/slideMasters/_rels/slideMaster1.xml.rels', rels([['rId1', 'slideLayout', '../slideLayouts/slideLayout1.xml'], ['rId2', 'theme', '../theme/theme1.xml']])],
      ['ppt/slideLayouts/slideLayout1.xml', LAYOUT],
      ['ppt/slideLayouts/_rels/slideLayout1.xml.rels', rels([['rId1', 'slideMaster', '../slideMasters/slideMaster1.xml']])],
      ['ppt/theme/theme1.xml', TEMA],
      ...(temLogo ? [['ppt/media/logo.jpg', bytesDoBase64(AEE.LOGO.jpg)]] : []),
      ...slides.flatMap((s, i) => [
        [`ppt/slides/slide${i + 1}.xml`, s.xml],
        [`ppt/slides/_rels/slide${i + 1}.xml.rels`, rels([['rId1', 'slideLayout', '../slideLayouts/slideLayout1.xml'], ...(s.comLogo ? [['rId2', 'image', '../media/logo.jpg']] : [])])],
      ]),
    ]);
  }

  AEE.pptx = { cores: CORES, retangulo, texto, elipse, linha, poligonal, rosca, imagem, slide, empacotar };

  AEE.baixarPptx = (nome, bytes) => {
    const url = URL.createObjectURL(new Blob([bytes], { type: CT.replace('presentationml', 'presentationml.presentation') }));
    const a = document.createElement('a');
    a.href = url;
    a.download = nome;
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  };
