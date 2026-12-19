'use client';
import { AEE } from '../aee.js';
import { alternador, botao, cabecalho, el, Fragmento, link } from '../ui/h.js';
import { baixarPlanilha } from '../ui/ui.jsx';
import { useMemoria } from '../ui/memoria.js';
import { abrirDialogoApresentacao } from './apresentacao-dialogo.jsx';

export function Composicao({ ctx }) {
  const { base } = ctx.estado;
  const [ordem, setOrdem] = useMemoria('composicao.ordem', 'tamanho');
  const aberto = base.periodos[base.periodos.length - 1];
  const filtro = { de: aberto.de, ate: aberto.ate, regionalId: null };
  const quadro = AEE.QUADROS.find((q) => q.id === 'composicao');
  const resultado = quadro.calcular(base, filtro);
  const linhas = [...resultado.linhas].sort((a, b) => (ordem === 'az' ? 0 : b[4] - a[4]) || a[0].localeCompare(b[0], 'pt-BR'));
  const soma = (i) => linhas.reduce((t, l) => t + l[i], 0);
  const total = soma(4);
  const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);
  return el(Fragmento, {},
    el('p', {}, link('← Painel', '#/painel')),
    cabecalho('Composição das regionais', 'Cadastro ' + aberto.ano + ', aberto o ano todo',
      alternador('Ordem das regionais', [['tamanho', 'Por tamanho'], ['az', 'A–Z']], ordem, setOrdem),
      botao('Exportar apresentação', () => abrirDialogoApresentacao(base, filtro)),
      botao('Baixar planilha', () => { const p = AEE.planilhaDoQuadro(quadro.titulo, filtro, null, resultado); baixarPlanilha(p.arquivo, p.bytes); }, 'cta')),
    el('section', { class: 'indicadores' }, [['Regionais', linhas.length], ['Integradas', soma(1)], ['Inscritas', soma(2)], ['Pendentes', soma(3)], ['Total', total]]
      .map(([nome, valor]) => el('div', { key: nome, class: 'indicador vidro' }, el('span', {}, nome), el('strong', {}, String(valor))))),
    el('div', { class: 'grade' }, linhas.map(([nome, integradas, inscritas, pendentes, casas]) => {
      const r = base.regionais.find((x) => x.nome === nome);
      return el('article', { key: nome, class: 'cartao-centro vidro' },
        el('div', { class: 'linha-entre' }, el('h2', {}, nome), el('span', { class: 'sub' }, r.pais)),
        el('p', { class: 'sub' }, casas + ' casas ativas, ' + pct(casas, total) + '% da Aliança'),
        el('div', { class: 'numeros' }, [['Integradas', integradas], ['Inscritas', inscritas], ['Pendentes', pendentes]]
          .map(([t, v]) => el('div', { key: t }, el('strong', {}, String(v)), el('span', {}, t + ' · ' + pct(v, casas) + '%')))),
        link('Abrir resumo da regional', '#/regionais/' + r.id));
    })));
}
