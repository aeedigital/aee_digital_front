'use client';
import { AEE } from '../aee.js';
import { botao, cabecalho, el, Fragmento, link, tabela } from '../ui/h.js';
import { modal } from '../ui/ui.jsx';
import { verRespostas } from './ficha.jsx';

const contar = (respostas) => AEE.TOPICOS.reduce((total, t) => total + (respostas[t.id].oferece === true ? 1 : 0) + t.campos
  .filter((c) => !AEE.valorVazio(c, respostas[t.id].valores[c.id])).length, 0);

// diferenças campo a campo entre dois conjuntos de respostas
function mudancas(base, topicos, antes, depois) {
  const linhas = [];
  for (const t of topicos) {
    const a = antes[t.id], d = depois[t.id];
    if (t.tipo === 'trabalho' && (a.oferece === true) !== (d.oferece === true)) {
      linhas.push([t.titulo, 'Oferece o trabalho?', a.oferece === true ? 'Sim' : 'Não', d.oferece === true ? 'Sim' : 'Não']);
      continue;
    }
    for (const c of t.campos) {
      const x = AEE.textoDoValor(c, a.valores[c.id], base);
      const y = AEE.textoDoValor(c, d.valores[c.id], base);
      if (x !== y) linhas.push([t.titulo, c.rotulo, x || 'Sem resposta', y || 'Sem resposta']);
    }
  }
  return linhas;
}

const abrirMudancas = (titulo, linhas) => modal({
  titulo, largo: true,
  corpo: linhas.length
    ? [el('p', { key: 'a', class: 'sub' }, linhas.length + ' campo(s) diferente(s).'), el('div', { key: 'b' }, tabela(['Tópico', 'Campo', 'Antes', 'Depois'], linhas, titulo))]
    : el('p', {}, 'Nenhuma diferença.'),
});

export function Historico({ params: { c }, ctx }) {
  const { base } = ctx.estado;
  const centro = AEE.centroPorId(base, c);
  const entregas = AEE.entregasDoCentro(base, c);
  const alteracoes = base.alteracoes.filter((a) => a.centroId === c).slice().reverse();

  const revisoes = entregas.map((e, i) => {
    const anterior = entregas[i + 1];
    return el('li', { key: e.ano + '-' + i, class: 'vidro caixa' },
      el('div', { class: 'linha-entre' },
        el('div', {}, el('h3', {}, e.origem === 'admin' ? 'Cadastro ' + e.ano + ' atualizado pela administração' : 'Revisão anual ' + e.ano),
          el('p', { class: 'sub' }, AEE.dataBR(e.entregueEm) + (e.atualizadaEm ? ' · atualizado pelo centro em ' + AEE.dataBR(e.atualizadaEm) : '') + ' · ' + contar(e.respostas) + ' respostas')),
        el('div', { class: 'acoes' },
          botao('Ver respostas', () => verRespostas(base, 'Respostas de ' + e.ano, e.respostas), 'sec btn-pequeno'),
          anterior && botao('Comparar com a anterior', () => abrirMudancas(anterior.ano + ' e ' + e.ano, mudancas(base, AEE.TOPICOS, anterior.respostas, e.respostas)), 'sec btn-pequeno'))));
  });
  const doAdmin = alteracoes.map((a, i) => {
    const t = AEE.topico(a.topicoId);
    return el('li', { key: i, class: 'vidro caixa' }, el('div', { class: 'linha-entre' },
      el('div', {}, el('h3', {}, (a.origem === 'centro' ? 'Atualização do centro: ' : 'Alteração da administração: ') + t.titulo), el('p', { class: 'sub' }, AEE.dataBR(a.em))),
      botao('Ver mudança', () => abrirMudancas(t.titulo, mudancas(base, [t], { [t.id]: a.antes }, { [t.id]: a.depois })), 'sec btn-pequeno')));
  });
  return el(Fragmento, {},
    el('p', {}, link('← Ficha de ' + centro.apelido, '#/centros/' + c)),
    cabecalho('Histórico', centro.nome),
    doAdmin.length ? el(Fragmento, {}, el('h2', {}, 'Alterações depois da entrega'), el('ul', { class: 'linha-tempo' }, doAdmin), el('h2', { style: 'margin-top:1.5rem' }, 'Revisões')) : null,
    revisoes.length ? el('ul', { class: 'linha-tempo' }, revisoes) : el('p', { class: 'sem-dados' }, 'Este centro ainda não tem cadastro entregue.'));
}
