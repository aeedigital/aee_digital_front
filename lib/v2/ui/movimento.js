// Transição entre telas (View Transitions API) e gravação adiada do que está sendo digitado.
import { AEE } from '../aee.js';

const reduzido = () => typeof window !== 'undefined' && !!window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
export const semMovimento = reduzido;

// aplica uma mudança de tela com transição; sem suporte ou com "reduzir movimento", aplica direto.
// `mudar` precisa atualizar a tela de forma síncrona (use flushSync do React).
export function transicao(mudar, tipo = 'tela') {
  if (!document.startViewTransition || reduzido() || document.visibilityState !== 'visible') {
    mudar();
    return Promise.resolve();
  }
  const raiz = document.documentElement;
  raiz.dataset.transicao = tipo;
  const t = document.startViewTransition(mudar);
  // uma transição nova interrompe a anterior: não é erro
  t.ready.catch(() => {});
  return t.finished.catch(() => {}).then(() => { if (raiz.dataset.transicao === tipo) delete raiz.dataset.transicao; });
}

let pendente = null;
export const adiar = (gravar) => {
  if (pendente) clearTimeout(pendente.espera);
  pendente = { gravar, espera: setTimeout(() => gravarPendente(), 300) };
};
export const descartarPendente = () => { if (pendente) clearTimeout(pendente.espera); pendente = null; };
export function gravarPendente() {
  if (!pendente) return;
  const { gravar } = pendente;
  descartarPendente();
  gravar();
}

// quem está digitando registra aqui como saber se há alterações não salvas
export const guarda = { atual: null };

AEE.adiar = adiar;
AEE.descartarPendente = descartarPendente;
AEE.gravarPendente = gravarPendente;
AEE.semMovimento = semMovimento;
