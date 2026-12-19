'use client';
import { AEE } from '../aee.js';
import { alternador, botao, cabecalho, el, Fragmento, link, tabela } from '../ui/h.js';
import { baixarPlanilha } from '../ui/ui.jsx';
import { useMemoria } from '../ui/memoria.js';

const COLUNAS = ['Regional', 'Centro', 'Cadastro', 'Classificação', 'Frequente', 'Entregue em'];
const resumir = (linhas) => ['Falta responder', 'Aguarda análise', 'Análise finalizada'].map((s) => [s, linhas.filter((l) => l.texto[2] === s).length]);

export function Relatorio({ ctx }) {
  const { base } = ctx.estado;
  const coordenador = ctx.sessao.perfil === 'coordenador';
  const anos = base.periodos.map((p) => p.ano);
  const [regionalId, setRegional] = useMemoria('relatorio.regional', '');
  const [anoEscolhido, setAno] = useMemoria('relatorio.ano', null);
  const [ordem, setOrdem] = useMemoria('relatorio.ordem', { coluna: 1, sentido: 1 });
  const ano = anoEscolhido !== null && anos.includes(anoEscolhido) ? anoEscolhido : anos[anos.length - 1];
  const daRegional = coordenador ? ctx.sessao.regionalId : regionalId;
  const linhas = AEE.linhasDoRelatorio(base, { regionalId: daRegional, ano });
  linhas.sort((a, b) => ordem.sentido * a.texto[ordem.coluna].localeCompare(b.texto[ordem.coluna], 'pt-BR', { numeric: true }) || a.texto[1].localeCompare(b.texto[1], 'pt-BR'));

  const cabeca = COLUNAS.map((nome, i) => ({
    rotulo: nome, ordem: ordem.coluna === i ? (ordem.sentido > 0 ? 'ascending' : 'descending') : 'none',
    conteudo: botao(nome + (ordem.coluna === i ? (ordem.sentido > 0 ? ' ▲' : ' ▼') : ''),
      () => setOrdem({ coluna: i, sentido: ordem.coluna === i ? -ordem.sentido : 1 }), 'sec btn-pequeno'),
  }));
  const tab = tabela(cabeca, linhas.map((l) => l.texto.map((v, i) => (i === 1 ? link(v, '#/centros/' + l.centro.id) : i === 5 ? (v ? AEE.dataBR(v) : '—') : v || '—'))),
    'Relatório do cadastro ' + ano, { cartoes: true });
  const nome = daRegional ? AEE.regionalPorId(base, daRegional).nome : 'Aliança';
  const baixar = () => {
    const p = AEE.planilhaDeCentros({ base, centros: linhas.map((l) => l.centro), titulo: 'Relatório ' + nome, ano, comRegional: true });
    baixarPlanilha(p.arquivo, p.bytes);
  };
  return el(Fragmento, {},
    cabecalho('Relatório do cadastro', nome + ' · cadastro ' + ano,
      coordenador ? null : el('select', { class: 'seletor', 'aria-label': 'Regional', value: regionalId, onChange: (e) => setRegional(e.target.value) },
        el('option', { value: '' }, 'Todas as regionais'), base.regionais.map((r) => el('option', { key: r.id, value: r.id }, r.nome))),
      alternador('Ano do cadastro', anos.map((a) => [a, String(a)]), ano, setAno, true),
      botao('Baixar planilha', baixar, 'cta')),
    el('section', { class: 'indicadores' }, [['Centros', linhas.length], ...resumir(linhas)]
      .map(([t, v]) => el('div', { key: t, class: 'indicador vidro' }, el('span', {}, t), el('strong', {}, String(v))))),
    tab);
}
