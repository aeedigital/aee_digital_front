import { AEE } from '../aee.js';
  const utf8 = new TextEncoder();

  const TABELA_CRC = new Uint32Array(256).map((_, n) => {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
  });
  function crc32(bytes) {
    let c = 0xffffffff;
    for (let i = 0; i < bytes.length; i++) c = TABELA_CRC[(c ^ bytes[i]) & 255] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  }

  // zip sem compressão (método 0)
  function zip(arquivos) {
    const partes = [];
    const central = [];
    let posicao = 0;
    const bloco = (tamanho, campos) => {
      const b = new DataView(new ArrayBuffer(tamanho));
      for (const [off, valor, bytes] of campos) {
        if (bytes === 2) b.setUint16(off, valor, true);
        else b.setUint32(off, valor, true);
      }
      return new Uint8Array(b.buffer);
    };
    const DATA_FIXA = 0x5a21; // 01/01/2025
    for (const [nome, texto] of arquivos) {
      const n = utf8.encode(nome);
      const dados = typeof texto === "string" ? utf8.encode(texto) : texto; // texto ou bytes (imagens)
      const crc = crc32(dados);
      const local = bloco(30, [[0, 0x04034b50, 4], [4, 20, 2], [6, 0x0800, 2], [12, DATA_FIXA, 2], [14, crc, 4],
        [18, dados.length, 4], [22, dados.length, 4], [26, n.length, 2]]);
      central.push(bloco(46, [[0, 0x02014b50, 4], [4, 20, 2], [6, 20, 2], [8, 0x0800, 2], [14, DATA_FIXA, 2], [16, crc, 4],
        [20, dados.length, 4], [24, dados.length, 4], [28, n.length, 2], [42, posicao, 4]]), n);
      partes.push(local, n, dados);
      posicao += local.length + n.length + dados.length;
    }
    const tamanhoCentral = central.reduce((s, p) => s + p.length, 0);
    const fim = bloco(22, [[0, 0x06054b50, 4], [8, arquivos.length, 2], [10, arquivos.length, 2],
      [12, tamanhoCentral, 4], [16, posicao, 4]]);
    const todas = [...partes, ...central, fim];
    const saida = new Uint8Array(todas.reduce((s, p) => s + p.length, 0));
    let o = 0;
    for (const p of todas) { saida.set(p, o); o += p.length; }
    return saida;
  }

  const escapar = (s) => String(s)
    // remove o que o XML 1.0 não aceita
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F￾￿]/g, '')
    .replace(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g, '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

  AEE.colunaXlsx = (i) => coluna(i);
  function coluna(i) {
    let s = '';
    for (let n = i + 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s;
    return s;
  }

  const CAB = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  const NS = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
  const NS_R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const NS_PKG = 'http://schemas.openxmlformats.org/package/2006';
  const MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml';

  // estilos disponíveis para as células: {v: valor, e: 'nome'}
  const ESTILOS = { titulo: 1, subtitulo: 2, cabecalho: 3, grupo: 4, grupo2: 5, dado: 6, centro: 7 };
  const TAMANHO_DA_LINHA = { cabecalho: 42, titulo: 26 };

  const XF = (fonte, preenchimento, borda, alinhamento = '') =>
    `<xf numFmtId="0" fontId="${fonte}" fillId="${preenchimento}" borderId="${borda}" xfId="0" applyFont="1" applyFill="1" applyBorder="1"${alinhamento ? ' applyAlignment="1"' : ''}${alinhamento ? `>${alinhamento}</xf>` : '/>'}`;
  const ALINHA = (h, quebra = true) => `<alignment${h ? ` horizontal="${h}"` : ''} vertical="${h === 'center' && !quebra ? 'center' : 'top'}"${quebra ? ' wrapText="1"' : ''}/>`;
  const ESTILOS_XML = () => `${CAB}<styleSheet xmlns="${NS}">` +
    '<fonts count="5"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font>' +
    '<font><b/><sz val="15"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>' +
    '<font><sz val="10"/><color rgb="FF5F6670"/><name val="Calibri"/></font></fonts>' +
    '<fills count="5"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>' +
    '<fill><patternFill patternType="solid"><fgColor rgb="FF123F58"/><bgColor indexed="64"/></patternFill></fill>' +
    '<fill><patternFill patternType="solid"><fgColor rgb="FFD8ECF1"/><bgColor indexed="64"/></patternFill></fill>' +
    '<fill><patternFill patternType="solid"><fgColor rgb="FFEEF5F9"/><bgColor indexed="64"/></patternFill></fill></fills>' +
    '<borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border>' +
    '<border><left style="thin"><color rgb="FFD5E3E7"/></left><right style="thin"><color rgb="FFD5E3E7"/></right><top style="thin"><color rgb="FFD5E3E7"/></top><bottom style="thin"><color rgb="FFD5E3E7"/></bottom><diagonal/></border></borders>' +
    '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
    `<cellXfs count="8">${[
      XF(0, 0, 0), XF(2, 0, 0), XF(4, 0, 0),
      XF(3, 2, 1, '<alignment horizontal="center" vertical="center" wrapText="1"/>'),
      XF(1, 3, 1, '<alignment horizontal="center" vertical="center" wrapText="1"/>'),
      XF(1, 4, 1, '<alignment horizontal="center" vertical="center" wrapText="1"/>'),
      XF(0, 0, 1, ALINHA(null)), XF(0, 0, 1, ALINHA('center')),
    ].join('')}</cellXfs>` +
    '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';

  const valorDe = (c) => (c !== null && typeof c === 'object' ? c.v : c);
  const estiloDe = (c) => (c !== null && typeof c === 'object' && ESTILOS[c.e] ? ESTILOS[c.e] : 0);

  function folha(aba) {
    const { linhas } = aba;
    const largurasAuto = [];
    const corpo = linhas.map((linha, i) => {
      const nomes = linha.map((c) => (c !== null && typeof c === 'object' ? c.e : null));
      const celulas = linha.map((c, j) => {
        const v = valorDe(c);
        if (v === null || v === undefined || v === '') {
          // célula vazia mantém a cor e a borda do estilo
          return estiloDe(c) ? `<c r="${coluna(j)}${i + 1}" s="${estiloDe(c)}"/>` : '';
        }
        const ref = coluna(j) + (i + 1);
        const s = estiloDe(c) ? ` s="${estiloDe(c)}"` : '';
        if (i > 3) largurasAuto[j] = Math.min(60, Math.max(largurasAuto[j] || 10, String(v).length + 2));
        if (typeof v === 'number' && Number.isFinite(v)) return `<c r="${ref}"${s}><v>${v}</v></c>`;
        // sempre texto, nunca fórmula
        return `<c r="${ref}"${s} t="inlineStr"><is><t xml:space="preserve">${escapar(String(v).slice(0, 32767))}</t></is></c>`;
      }).join('');
      const alta = nomes.find((n) => TAMANHO_DA_LINHA[n]);
      const altura = alta ? ` ht="${TAMANHO_DA_LINHA[alta]}" customHeight="1"` : '';
      return `<row r="${i + 1}"${altura}>${celulas}</row>`;
    }).join('');
    const larguras = aba.larguras || largurasAuto;
    const cols = larguras.length
      ? '<cols>' + Array.from(larguras, (w, j) => `<col min="${j + 1}" max="${j + 1}" width="${w || 14}" customWidth="1"/>`).join('') + '</cols>'
      : '';
    let painel = '';
    if (aba.congelar && (aba.congelar.linhas || aba.congelar.colunas)) {
      const { linhas: yl = 0, colunas: xc = 0 } = aba.congelar;
      const ativo = xc && yl ? 'bottomRight' : yl ? 'bottomLeft' : 'topRight';
      painel = '<sheetViews><sheetView workbookViewId="0">' +
        `<pane${xc ? ` xSplit="${xc}"` : ''}${yl ? ` ySplit="${yl}"` : ''} topLeftCell="${coluna(xc)}${yl + 1}" activePane="${ativo}" state="frozen"/>` +
        `<selection pane="${ativo}"/></sheetView></sheetViews>`;
    }
    const topo = aba.filtro ? linhas[aba.filtro - 1] : null;
    const filtro = topo ? `<autoFilter ref="A${aba.filtro}:${coluna(topo.length - 1)}${aba.filtro}"/>` : '';
    const mesclas = aba.mesclar && aba.mesclar.length
      ? `<mergeCells count="${aba.mesclar.length}">${aba.mesclar.map((r) => `<mergeCell ref="${r}"/>`).join('')}</mergeCells>` : '';
    return `${CAB}<worksheet xmlns="${NS}">${painel}<sheetFormatPr defaultRowHeight="15"/>${cols}<sheetData>${corpo}</sheetData>${filtro}${mesclas}</worksheet>`;
  }

  function nomesDeAba(abas) {
    const usados = new Set();
    return abas.map((aba, i) => {
      const limpo = String(aba.nome || '').replace(/[\[\]:*?\/\\]/g, ' ').replace(/^'+|'+$/g, '').trim() || 'Planilha ' + (i + 1);
      let nome = limpo.slice(0, 31);
      for (let n = 2; usados.has(nome.toLowerCase()); n++) nome = limpo.slice(0, 31 - String(n).length - 1) + ' ' + n;
      usados.add(nome.toLowerCase());
      return nome;
    });
  }

  AEE.zip = zip;

  AEE.criarXlsx = function (abas) {
    const nomes = nomesDeAba(abas);
    const indices = abas.map((_, i) => i + 1);
    return zip([
      ['[Content_Types].xml', `${CAB}<Types xmlns="${NS_PKG}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${MIME}.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="${MIME}.styles+xml"/>${indices.map((i) => `<Override PartName="/xl/worksheets/sheet${i}.xml" ContentType="${MIME}.worksheet+xml"/>`).join('')}</Types>`],
      ['_rels/.rels', `${CAB}<Relationships xmlns="${NS_PKG}/relationships"><Relationship Id="rId1" Type="${NS_R}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
      ['xl/workbook.xml', `${CAB}<workbook xmlns="${NS}" xmlns:r="${NS_R}"><sheets>${nomes.map((n, i) => `<sheet name="${escapar(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`],
      ['xl/_rels/workbook.xml.rels', `${CAB}<Relationships xmlns="${NS_PKG}/relationships">${indices.map((i) => `<Relationship Id="rId${i}" Type="${NS_R}/worksheet" Target="worksheets/sheet${i}.xml"/>`).join('')}<Relationship Id="rId${abas.length + 1}" Type="${NS_R}/styles" Target="styles.xml"/></Relationships>`],
      ['xl/styles.xml', ESTILOS_XML()],
      ...abas.map((aba, i) => [`xl/worksheets/sheet${i + 1}.xml`, folha(aba)]),
    ]);
  };

  AEE.slug = (s) => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'planilha';
