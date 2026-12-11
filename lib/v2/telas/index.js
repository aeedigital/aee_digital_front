import { Entrada, NaoEncontrado } from './entrada.jsx';
import { Painel } from './painel.jsx';
import { Regionais, Regional } from './regionais.jsx';
import { Centros } from './centros.jsx';
import { Ficha, Topico } from './ficha.jsx';
import { Historico } from './historico.jsx';
import { Consulta, ConsultaRegional, ConsultaCentro } from './consulta.jsx';
import { Relatorio } from './relatorio.jsx';
import { Composicao } from './composicao.jsx';
import { Revisao } from './revisao.jsx';

// nome da rota (core/router.js) → tela
export const TELAS = {
  entrada: Entrada, painel: Painel, composicao: Composicao, relatorio: Relatorio, regionais: Regionais, regional: Regional,
  centros: Centros, ficha: Ficha, historico: Historico, topico: Topico, consulta: Consulta, consultaRegional: ConsultaRegional,
  consultaCentro: ConsultaCentro, revisao: Revisao, naoEncontrado: NaoEncontrado,
};
