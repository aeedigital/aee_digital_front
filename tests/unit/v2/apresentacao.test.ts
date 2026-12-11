// @ts-nocheck
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { AEE } from '@/lib/v2';

const base = AEE.gerarBase();
const periodo = base.periodos[base.periodos.length - 1];
const filtro = { de: periodo.de, ate: periodo.ate, regionalId: null };
const dados = AEE.dadosApresentacao(base, filtro, AEE.HOJE);

function entradas(u8) {
  const v = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  const fim = u8.length - 22;
  assert.strictEqual(v.getUint32(fim, true), 0x06054b50);
  const total = v.getUint16(fim + 10, true);
  let o = v.getUint32(fim + 16, true);
  const saida = {};
  for (let i = 0; i < total; i++) {
    const tam = v.getUint32(o + 24, true), nome = v.getUint16(o + 28, true), extra = v.getUint16(o + 30, true), com = v.getUint16(o + 32, true), local = v.getUint32(o + 42, true);
    const n = new TextDecoder().decode(u8.subarray(o + 46, o + 46 + nome));
    const ini = local + 30 + v.getUint16(local + 26, true) + v.getUint16(local + 28, true);
    saida[n] = u8.subarray(ini, ini + tam);
    o += 46 + nome + extra + com;
  }
  return saida;
}
const texto = (b) => new TextDecoder().decode(b);
// confere se as tags abrem e fecham em ordem (XML bem formado, sem DOM)
function balanceado(xml) {
  const pilha = [];
  for (const [t] of xml.matchAll(/<[^!?][^>]*>/g)) {
    if (t.endsWith('/>')) continue;
    const nome = t.replace(/^<\/?([^\s>/]+).*$/s, '$1');
    if (t.startsWith('</')) assert.strictEqual(pilha.pop(), nome, 'fecha ' + nome);
    else pilha.push(nome);
  }
  assert.strictEqual(pilha.length, 0);
}
const slidesDe = (e) => Object.keys(e).filter((k) => /^ppt\/slides\/slide\d+\.xml$/.test(k));

test('apresentação: os números são os mesmos do painel', () => {
  const ind = Object.fromEntries(AEE.indicadores(base, filtro, AEE.HOJE).map((i) => [i.id, i.valor]));
  assert.strictEqual(dados.indicadores.concluidas.valor, ind.concluidas);
  assert.strictEqual(dados.indicadores.percentual.valor, ind.percentual);
  const a = dados.adesao;
  assert.strictEqual(a.faltaResponder + a.aguardaAnalise + a.finalizada, ind.total);
  assert.strictEqual(a.integradas + a.inscritas + a.pendentes, ind.total);
  assert.strictEqual(dados.regionais.reduce((s, r) => s + r.centros, 0), ind.total);
  assert.strictEqual(dados.escopo, 'Todas as regionais');
});

test('apresentação: slides disponíveis variam com o escopo', () => {
  const todos = AEE.slidesDaApresentacao(dados).map((s) => s.id);
  for (const id of ['capa', 'resumo', 'evolucao', 'adesao', 'ranking', 'composicao', 'porRegional', 'encerramento']) assert.ok(todos.includes(id), id);
  const umaRegional = AEE.dadosApresentacao(base, { ...filtro, regionalId: base.regionais[0].id }, AEE.HOJE);
  const ids = AEE.slidesDaApresentacao(umaRegional).map((s) => s.id);
  for (const id of ['ranking', 'atencao', 'composicao', 'porRegional']) assert.ok(!ids.includes(id), id + ' não vale para uma regional');
  assert.strictEqual(umaRegional.escopo, base.regionais[0].nome);
});

test('apresentação: arquivo válido, com logo, slides bem formados e na ordem', () => {
  const ids = AEE.slidesDaApresentacao(dados).filter((s) => s.padrao).map((s) => s.id);
  const e = entradas(AEE.criarApresentacao(dados, ids));
  for (const parte of ['[Content_Types].xml', '_rels/.rels', 'ppt/presentation.xml', 'ppt/theme/theme1.xml', 'ppt/media/logo.jpg']) assert.ok(e[parte], parte);
  assert.deepStrictEqual([...e['ppt/media/logo.jpg'].subarray(0, 3)], [0xff, 0xd8, 0xff]);
  const slides = slidesDe(e);
  assert.ok(slides.length >= ids.length);
  for (const s of slides) balanceado(texto(e[s]));
  for (const k of Object.keys(e).filter((x) => x.endsWith('.rels') || x.endsWith('.xml'))) balanceado(texto(e[k]));
  const rels1 = texto(e['ppt/slides/_rels/slide1.xml.rels']);
  assert.match(rels1, /media\/logo\.jpg/); // a capa usa o logo
  assert.match(texto(e['ppt/slides/slide1.xml']), /Todas as regionais/);
});

test('apresentação: a composição das regionais vem primeiro e o andamento do cadastro fica desmarcado', () => {
  const lista = AEE.slidesDaApresentacao(dados);
  const padrao = lista.filter((s) => s.padrao).map((s) => s.id);
  for (const id of ['capa', 'composicao', 'porRegional', 'trabalhos', 'encerramento']) assert.ok(padrao.includes(id), id + ' marcado por padrão');
  for (const id of ['resumo', 'evolucao', 'adesao', 'ranking', 'atencao', 'acessibilidade']) assert.ok(!padrao.includes(id), id + ' desmarcado por padrão');
  const ids = lista.map((s) => s.id);
  assert.ok(ids.indexOf('composicao') < ids.indexOf('resumo') && ids.indexOf('porRegional') < ids.indexOf('resumo'));
  const e = entradas(AEE.criarApresentacao(dados, ['resumo']));
  assert.match(texto(e['ppt/slides/slide1.xml']), new RegExp(`${dados.indicadores.percentual.valor}% dos centros concluíram`));
});

test('apresentação: slide de trabalhos mostra o percentual de casas e destaca os menos oferecidos', () => {
  const e = entradas(AEE.criarApresentacao(dados, ['trabalhos']));
  const slides = slidesDe(e);
  assert.strictEqual(slides.length, 1);
  const t = texto(e[slides[0]]);
  const menos = [...dados.trabalhos].sort((a, b) => a[2] - b[2] || a[0].localeCompare(b[0], 'pt-BR')).slice(0, 3);
  assert.ok(t.includes('Menos oferecidos'));
  for (const l of menos) assert.ok(t.includes(l[0].replace(/&/g, '&amp;')), l[0]);
  for (const l of dados.trabalhos) assert.ok(t.includes(`>${l[2]}%<`), 'percentual de ' + l[0]);
  balanceado(t);
});

test('apresentação: nomes dos centros saem em fonte grande (para projetar)', () => {
  const e = entradas(AEE.criarApresentacao(dados, ['porRegional']));
  const abc = slidesDe(e).map((s) => texto(e[s])).find((t) => t.includes('>ABC<'));
  const nome = base.centros.find((c) => c.status === 'Integrada' && c.regionalId === dados.regionais.find((r) => r.nome === 'ABC').id).nome;
  const trecho = abc.slice(0, abc.indexOf(nome.replace(/&/g, '&amp;')));
  const tamanho = Number(trecho.slice(trecho.lastIndexOf('sz="') + 4).split('"')[0]);
  assert.ok(tamanho >= 1300, 'fonte de pelo menos 13 pt, achei ' + tamanho);
});

test('apresentação: slide por regional segue o layout do arquivo da AEE (listas numeradas e total de casas)', () => {
  const e = entradas(AEE.criarApresentacao(dados, ['porRegional']));
  const com = slidesDe(e);
  const textos = com.map((s) => texto(e[s]));
  const comuns = dados.regionais.filter((r) => !/^EXTERIOR/i.test(r.nome));
  assert.ok(com.length >= comuns.length + 1); // uma por regional, mais o grupo EXTERIOR
  const r = comuns.find((x) => x.nome === 'ABC');
  const abc = textos.find((t) => t.includes('>REGIONAL<') && t.includes('>ABC<'));
  assert.ok(abc, 'slide da ABC');
  const ni = r.integradasNomes.length, ns = r.inscritasNomes.length;
  assert.ok(abc.includes(`>${ni}<`) && abc.includes(`>${ns}<`), 'números grandes das duas listas');
  assert.ok(abc.includes(`>${ni + ns}<`), 'total de casas no centro da rosca');
  assert.match(abc, new RegExp(`>${ni} · ${Math.round((ni / (ni + ns)) * 100)}%<`));
  assert.ok(abc.includes(r.integradasNomes[0].replace(/&/g, '&amp;')));
  assert.ok(!abc.includes('Grupos Integrados'), 'sem o formato de tabela antigo');
  const exterior = textos.filter((t) => t.includes('>EXTERIOR'));
  assert.ok(exterior.length >= 1);
  assert.match(exterior[0], />ARGENTINA</); // faixa por país
  com.forEach((s) => balanceado(texto(e[s])));
  const sem = slidesDe(entradas(AEE.criarApresentacao(dados, ['capa'])));
  assert.strictEqual(sem.length, 1);
});

test('apresentação: ids de slides que não valem para o escopo são ignorados', () => {
  const umaRegional = AEE.dadosApresentacao(base, { ...filtro, regionalId: base.regionais[0].id }, AEE.HOJE);
  assert.strictEqual(slidesDe(entradas(AEE.criarApresentacao(umaRegional, ['ranking', 'atencao']))).length, 0);
});

test('apresentação: nomes com & e < são escapados', () => {
  const d = JSON.parse(JSON.stringify(dados));
  d.regionais[0].nome = 'A & B <C>';
  d.escopo = 'A & B <C>';
  const e = entradas(AEE.criarApresentacao(d, ['capa', 'ranking', 'porRegional']));
  const todos = slidesDe(e).map((s) => texto(e[s])).join('');
  assert.ok(!todos.includes('A & B'));
  assert.match(todos, /A &amp; B &lt;C&gt;/);
  slidesDe(e).forEach((s) => balanceado(texto(e[s])));
});

test('destaques: título do resumo compara com o ano anterior', () => {
  const d = JSON.parse(JSON.stringify(dados));
  d.indicadores.percentual = { ...d.indicadores.percentual, valor: 92, anterior: 88 };
  assert.match(AEE.destaques(d).tituloResumo, /^92% dos centros concluíram o cadastro, 4 pontos acima do ano anterior$/);
  d.indicadores.percentual.anterior = 93;
  assert.match(AEE.destaques(d).tituloResumo, /1 ponto abaixo do ano anterior$/);
  d.indicadores.percentual.anterior = 92;
  assert.match(AEE.destaques(d).tituloResumo, /igual ao ano anterior$/);
  d.indicadores.percentual.anterior = null;
  assert.strictEqual(AEE.destaques(d).tituloResumo, '92% dos centros concluíram o cadastro');
});

test('destaques: regras de regionais (abaixo de 50%, concentração) e frases omitidas sem dado', () => {
  const r = (nome, centros, semResposta) => ({ nome, centros, semResposta, concluidas: centros - semResposta, percentual: Math.round(((centros - semResposta) / centros) * 100) });
  const d = JSON.parse(JSON.stringify(dados));
  d.regionais = [r('A', 10, 1), r('B', 10, 6), r('C', 10, 8), r('D', 10, 4), r('E', 10, 0)];
  d.regional = null;
  const t = AEE.destaques(d);
  assert.deepStrictEqual(t.ordenadas.map((x) => x.nome), ['E', 'A', 'D', 'B', 'C']);
  assert.match(t.tituloRanking, /^E, A e D lideram; 2 regionais pedem atenção$/);
  assert.ok(t.ranking.includes('Abaixo de 50%: C e B.'));
  assert.match(t.tituloAtencao, /^19 centros ainda não responderam; C concentra 8$/);
  assert.ok(t.atencao.some((f) => /somam 95%/.test(f))); // (8+6+4)/19
  d.regionais = [r('A', 10, 0), r('B', 10, 0)];
  const livre = AEE.destaques(d);
  assert.match(livre.tituloRanking, /nenhuma regional está abaixo de 50%$/);
  assert.strictEqual(livre.tituloAtencao, '');
  assert.ok(!livre.resumo.some((f) => /abaixo de 50%|pendências/.test(f)));
});

test('destaques: evolução cita pico, metade e última entrega com os dados da série', () => {
  const d = JSON.parse(JSON.stringify(dados));
  const dias = ['01/03/2026', '02/03/2026', '03/03/2026', '04/03/2026'];
  d.hoje = '2026-03-06';
  d.periodoAberto = true;
  d.indicadores.total.valor = 10;
  d.evolucao.series = [{ nome: 'x', pontos: dias.map((rotulo, i) => ({ rotulo, valor: [1, 2, 7, 7][i] })) }];
  const t = AEE.destaques(d);
  assert.ok(t.evolucao.includes('03/03 foi o dia com mais entregas (5).'));
  assert.ok(t.evolucao.includes('Metade dos centros concluiu até 03/03.'));
  assert.ok(t.evolucao.includes('A última entrega foi há 3 dias.'));
  assert.match(t.tituloEvolucao, /7 revisões concluídas no período/);
  d.evolucao.series.push({ nome: 'y', pontos: dias.map((rotulo, i) => ({ rotulo, valor: [0, 1, 3, 4][i] })) });
  assert.match(AEE.destaques(d).tituloEvolucao, /3 a mais que na mesma data do ano passado/);
});

test('apresentação: ano anterior incompleto não vira comparação enganosa', () => {
  const b = JSON.parse(JSON.stringify(base));
  const ant = periodo.ano - 1;
  // deixa só 2 revisões do ano anterior
  let guardadas = 0;
  b.entregas = b.entregas.filter((e) => !(e.origem === 'revisao' && e.entregueEm.startsWith(String(ant))) || (guardadas++ < 2));
  const d = AEE.dadosApresentacao(b, filtro, AEE.HOJE);
  assert.strictEqual(d.semComparacao, true);
  assert.strictEqual(d.evolucao.series.length, 1);
  assert.strictEqual(d.indicadores.percentual.anterior, null);
  assert.ok(!/acima do ano anterior|abaixo do ano anterior/.test(AEE.destaques(d).tituloResumo));
  assert.ok(!/ano passado/.test(AEE.destaques(d).tituloEvolucao));
  assert.strictEqual(dados.semComparacao, false); // dados de demonstração têm ano anterior completo
});
