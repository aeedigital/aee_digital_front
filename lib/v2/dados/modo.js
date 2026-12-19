import { AEE } from '../aee.js';
const g = globalThis;
  // com NEXT_PUBLIC_API_URL definida, fala com a API (/auth e /v2); sem ela, roda com dados fictícios em memória
  const CONFIG = g.AEE_CONFIG || (process.env.NEXT_PUBLIC_API_URL
    ? { modo: 'api', apiUrl: process.env.NEXT_PUBLIC_API_URL.replace(/\/$/, '') }
    : { modo: 'memoria', apiUrl: '' });
  AEE.CONFIG = CONFIG;
  AEE.modoApi = CONFIG.modo === 'api';

  // Operações que as telas pedem por nome. No modo demonstração só mexem na memória;
  // o modo API (js/dados/espelho.js) troca estas funções por versões que também chamam o servidor.
  AEE.dados = {
    analisar(estado, centro, entrega, { situacao, frequente }, hoje) {
      entrega.analise = { situacao, frequente, finalizadaEm: hoje };
      centro.status = situacao;
      estado.salvar();
      return Promise.resolve({ ok: true });
    },
  };

  // base vazia: no modo API nada de demonstração aparece, tudo vem do servidor
  AEE.baseVazia = () => ({ regionais: [], centros: [], periodos: [], entregas: [], alteracoes: [] });
