'use client';
import { useState } from 'react';
import { AEE } from '../aee.js';
import { botao, cabecalho, campoRotulado, el, Fragmento, iniciais, link, paginacao, selo, tabela } from '../ui/h.js';
import { baixarPlanilha } from '../ui/ui.jsx';
import { useMemoria } from '../ui/memoria.js';

const VAZIOS = { busca: '', nome: '', apelido: '', cidade: '', regional: '', status: '' };
const COLUNAS = ['Nome do centro', 'Nome curto', 'Regional', 'CNPJ', 'Endereço', 'Cidade/Estado', 'Fundação', 'Status', 'Assistência Espiritual'];
// nome e nome curto aparecem juntos na primeira coluna
const RESUMIDAS = [0, 2, 5, 7, 8];
const TODAS = [0, 2, 3, 4, 5, 6, 7, 8];

function linhaDoCentro(base, centro) {
  const r = AEE.dadosAtuais(base, centro);
  const loc = r.localizacao.valores, dados = r.centro.valores;
  const regional = AEE.regionalPorId(base, centro.regionalId);
  const colunas = [centro.nome, centro.apelido, regional ? regional.nome : '', dados.cnpj || '',
    [loc.endereco, loc.bairro, loc.cep].filter(Boolean).join(', '), [loc.cidade, loc.uf].filter(Boolean).join(' / '),
    dados.fundacao ? AEE.dataBR(dados.fundacao) : '', centro.status, AEE.atendimentos(r).join('\n')];
  // datas ordenam pelo formato ano-mês-dia
  const chaves = colunas.map((v, i) => (i === 6 ? dados.fundacao || '' : v));
  return { centro, colunas, chaves, cidade: loc.cidade || '' };
}

export function Centros({ ctx }) {
  const { base } = ctx.estado;
  const [filtros, setFiltros] = useMemoria('centros.filtros', VAZIOS);
  const [ordem, setOrdem] = useMemoria('centros.ordem', { coluna: 2, sentido: 1 });
  const [pagina, setPagina] = useMemoria('centros.pagina', 1);
  const [todasAsColunas, setTodas] = useMemoria('centros.todas', false);
  const [filtrosAbertos, setAbertos] = useMemoria('centros.abertos', false);
  const [, forcar] = useState(0);

  const todas = base.centros.map((c) => linhaDoCentro(base, c));
  const tem = (texto, busca) => AEE.semAcento(texto).includes(AEE.semAcento(busca.trim()));
  const vazio = (l) => (l.chaves[ordem.coluna] ? 0 : 1);
  const visiveis = todas.filter((l) => tem([l.centro.nome, l.centro.apelido, l.cidade, l.colunas[3]].join(' '), filtros.busca) &&
    tem(l.centro.nome, filtros.nome) && tem(l.centro.apelido, filtros.apelido) && tem(l.cidade, filtros.cidade) &&
    (!filtros.regional || l.centro.regionalId === filtros.regional) && (!filtros.status || l.centro.status === filtros.status))
    .sort((a, b) => vazio(a) - vazio(b) || ordem.sentido * a.chaves[ordem.coluna].localeCompare(b.chaves[ordem.coluna], 'pt-BR', { numeric: true }) ||
      a.centro.nome.localeCompare(b.centro.nome, 'pt-BR'));
  const p = AEE.paginar(visiveis, pagina, 25);

  const mudar = (chave, valor) => { setFiltros({ ...filtros, [chave]: valor }); setPagina(1); };
  const texto = (chave, rotulo, dica) => campoRotulado(rotulo, el('input', { type: 'search', placeholder: dica, value: filtros[chave], onInput: (e) => mudar(chave, e.target.value) }));
  const lista = (chave, rotulo, opcoes, todos) => campoRotulado(rotulo, el('select', { value: filtros[chave], onChange: (e) => mudar(chave, e.target.value) },
    el('option', { value: '' }, todos), opcoes.map(([v, t]) => el('option', { key: v, value: v }, t))));

  const celula = (l, i) => {
    if (i === 0) {
      return el('span', { class: 'com-avatar' }, el('span', { class: 'avatar', 'aria-hidden': 'true' }, iniciais(l.centro.apelido)),
        el('span', { class: 'duas-linhas' }, link(l.colunas[0], '#/centros/' + l.centro.id, 'link-linha'), el('small', {}, l.centro.apelido)));
    }
    return i === 7 ? selo(l.colunas[i]) : l.colunas[i] || '—';
  };
  const indices = todasAsColunas ? TODAS : RESUMIDAS;
  const cabecalhoDaTabela = indices.map((i) => ({
    rotulo: COLUNAS[i],
    ordem: ordem.coluna === i ? (ordem.sentido > 0 ? 'ascending' : 'descending') : null,
    conteudo: el('button', {
      type: 'button', class: 'cabecalho-ordem', 'aria-label': 'Ordenar por ' + COLUNAS[i],
      onClick: () => { setOrdem({ coluna: i, sentido: ordem.coluna === i ? -ordem.sentido : 1 }); setPagina(1); },
    }, COLUNAS[i] + (ordem.coluna === i ? (ordem.sentido > 0 ? ' ▲' : ' ▼') : '')),
  }));
  const baixar = () => {
    const aberto = base.periodos[base.periodos.length - 1];
    const pl = AEE.planilhaDeCentros({ base, centros: visiveis.map((l) => l.centro), titulo: 'Centros', ano: aberto.ano, comRegional: true });
    baixarPlanilha(pl.arquivo, pl.bytes);
  };
  return el(Fragmento, {},
    cabecalho('Centros', 'Clique em um centro para abrir a ficha e alterar qualquer informação.', botao('Baixar lista filtrada', baixar, 'cta')),
    el('div', { class: 'barra-busca' },
      texto('busca', 'Buscar centro', 'Nome, cidade ou CNPJ'),
      botao('Mais filtros', () => setAbertos(!filtrosAbertos), 'sec', { 'aria-expanded': String(filtrosAbertos) }),
      botao('Limpar filtros', () => { setFiltros(VAZIOS); setPagina(1); forcar((v) => v + 1); }, 'texto'),
      el('label', { class: 'marcar' }, el('input', { type: 'checkbox', checked: todasAsColunas, onChange: (e) => setTodas(e.target.checked) }), 'Todas as colunas')),
    el('div', { class: 'filtros cartao filtros-extras', hidden: !filtrosAbertos },
      texto('nome', 'Nome do centro', 'Pesquisar por nome'), texto('apelido', 'Nome curto', 'Pesquisar por nome curto'), texto('cidade', 'Cidade', 'Pesquisar por cidade'),
      lista('regional', 'Regional', base.regionais.map((r) => [r.id, r.nome]), 'Todas'),
      lista('status', 'Status', ['Integrada', 'Inscrita', 'Pendente', 'Inativa'].map((s) => [s, s]), 'Todos')),
    el('p', { class: 'sub', role: 'status' }, 'Exibindo ' + visiveis.length + ' de ' + todas.length + ' centro(s)'),
    el('div', {},
      tabela(cabecalhoDaTabela, p.itens.map((l) => indices.map((i) => celula(l, i))), 'Lista de centros', { cartoes: true, fixa: true }),
      paginacao(p, visiveis.length, setPagina)));
}
