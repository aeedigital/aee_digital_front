// Filtros e ordens que cada tela lembra enquanto a pessoa navega pela sessão (limpos ao sair).
import { useState } from 'react';
import { flushSync } from 'react-dom';
import { transicao } from './movimento.js';

const guardado = new Map();
export const limparMemoria = () => guardado.clear();

// como useState, mas o valor sobrevive à troca de tela. animar: troca com a transição de filtro do painel.
export function useMemoria(chave, inicial, { animar = false } = {}) {
  const [valor, definir] = useState(() => (guardado.has(chave) ? guardado.get(chave) : inicial));
  const gravar = (novo) => {
    const mudar = () => { guardado.set(chave, novo); definir(novo); };
    if (animar) transicao(() => flushSync(mudar), 'filtro');
    else mudar();
  };
  return [valor, gravar];
}
