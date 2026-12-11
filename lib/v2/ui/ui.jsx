'use client';
// Janelas, avisos e menu flutuante. O provedor guarda a lista de janelas abertas;
// as funções modal(), confirmar() e aviso() podem ser chamadas de qualquer lugar.
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal, flushSync } from 'react-dom';
import { el, botao, icone, Fragmento } from './h.js';
import { semMovimento } from './movimento.js';

let controlador = null;
let seq = 0;

// Abre uma janela. Devolve { fechar, elemento } (elemento só existe depois de montada).
export function modal(def) {
  if (!controlador) throw new Error('UiProvider ausente');
  const item = { id: ++seq, def, no: null, fechar: () => {} };
  flushSync(() => controlador.abrir(item));
  return { fechar: () => item.fechar(), get elemento() { return item.no; } };
}

export const confirmar = (titulo, texto, acao, rotulo = 'Confirmar', tipo = 'cta') => modal({
  titulo, corpo: el('p', {}, texto),
  acoes: [{ texto: 'Cancelar' }, { texto: rotulo, tipo, aoClicar: acao }],
});

export const aviso = (texto) => { if (controlador) controlador.avisar(texto); };

function Dialogo({ item, remover }) {
  const ref = useRef(null);
  const [saindo, setSaindo] = useState(false);
  const { titulo, corpo, acoes = [], largo = false, aoFechar = null, temAlteracoes = null, persistir = false } = item.def;
  const estado = useRef({ fechada: false, comecouFora: false });

  const tirar = () => { const d = ref.current; if (d && d.open) d.close(); remover(item); };
  const fechar = () => {
    if (estado.current.fechada) return;
    estado.current.fechada = true;
    if (aoFechar) { aoFechar(tirar); return; }
    if (semMovimento()) { tirar(); return; }
    setSaindo(true);
    setTimeout(tirar, 150);
  };
  const desistir = () => {
    if (!temAlteracoes || !temAlteracoes()) { fechar(); return; }
    confirmar('Há alterações não salvas', 'Sair agora descarta o que você digitou.', fechar, 'Descartar', 'perigo');
  };
  item.fechar = fechar;

  useLayoutEffect(() => {
    const d = ref.current;
    item.no = d;
    if (d && !d.open) d.showModal();
    return () => { item.no = null; };
  }, [item]);

  return el('dialog', {
    ref, class: 'modal' + (largo ? ' modal-largo' : '') + (saindo ? ' saindo' : ''), 'aria-label': titulo, 'data-persistir': persistir || null,
    onCancel: (e) => { e.preventDefault(); desistir(); },
    // clicar no fundo escurecido fecha; começar a clicar dentro e soltar fora (selecionar texto) não conta
    onPointerDown: (e) => { estado.current.comecouFora = e.target === ref.current; },
    onClick: (e) => { if (e.target === ref.current && estado.current.comecouFora) desistir(); estado.current.comecouFora = false; },
  },
  el('header', { class: 'modal-topo' }, el('h2', {}, titulo), botao('Fechar', desistir, 'texto')),
  el('div', { class: 'modal-corpo' }, corpo),
  acoes.length ? el('footer', { class: 'modal-acoes' }, acoes.map((a, i) => botao(a.texto, () => {
    if (!a.aoClicar) { desistir(); return; }
    if (a.aoClicar() !== false) fechar();
  }, a.tipo || 'sec', { key: i }))) : null);
}

export function UiProvider({ children }) {
  const [janelas, setJanelas] = useState([]);
  const [avisos, setAvisos] = useState([]);
  useEffect(() => {
    controlador = {
      abrir: (item) => setJanelas((l) => [...l, item]),
      avisar: (texto) => {
        const id = ++seq;
        setAvisos((l) => [...l, { id, texto, saindo: false }]);
        setTimeout(() => setAvisos((l) => l.map((a) => (a.id === id ? { ...a, saindo: true } : a))), 4300);
        setTimeout(() => setAvisos((l) => l.filter((a) => a.id !== id)), 4500);
      },
    };
    return () => { controlador = null; };
  }, []);
  const remover = (item) => flushSync(() => setJanelas((l) => l.filter((x) => x !== item)));
  // dentro de uma janela aberta, o aviso precisa ficar na camada dela
  const alvo = typeof document === 'undefined' ? null : document.querySelector('dialog[open]') || document.body;
  const caixa = el('div', { id: 'avisos', role: 'status', 'aria-live': 'polite' },
    avisos.map((a) => el('div', { key: a.id, class: 'aviso' + (a.saindo ? ' saindo' : '') }, a.texto)));
  return el(Fragmento, {}, children,
    janelas.map((j) => el(Dialogo, { key: j.id, item: j, remover })),
    avisos.length && alvo ? createPortal(caixa, alvo) : null);
}

// botão "⋯" com ações nomeadas; itens: {texto, icone, aoClicar} ou {texto, icone, href}
export function Menu({ rotulo, itens }) {
  const [aberto, setAberto] = useState(false);
  const gatilho = useRef(null);
  const caixa = useRef(null);
  const [pos, setPos] = useState({ top: 0, left: 0 });

  useLayoutEffect(() => {
    if (!aberto || !gatilho.current || !caixa.current) return;
    const r = gatilho.current.getBoundingClientRect();
    const c = caixa.current;
    const acima = r.bottom + c.offsetHeight + 8 > window.innerHeight;
    setPos({ top: acima ? r.top - c.offsetHeight - 4 : r.bottom + 4, left: Math.max(8, r.right - c.offsetWidth) });
    const primeiro = c.querySelector('a, button');
    if (primeiro) primeiro.focus({ preventScroll: true });
  }, [aberto]);

  useEffect(() => {
    if (!aberto) return undefined;
    const fechar = () => setAberto(false);
    const fora = (e) => { if (caixa.current && !caixa.current.contains(e.target)) fechar(); };
    const tecla = (e) => { if (e.key === 'Escape') { fechar(); if (gatilho.current) gatilho.current.focus(); } };
    document.addEventListener('click', fora);
    document.addEventListener('keydown', tecla);
    window.addEventListener('scroll', fechar, true);
    window.addEventListener('hashchange', fechar);
    return () => {
      document.removeEventListener('click', fora);
      document.removeEventListener('keydown', tecla);
      window.removeEventListener('scroll', fechar, true);
      window.removeEventListener('hashchange', fechar);
    };
  }, [aberto]);

  return el(Fragmento, {},
    el('button', {
      ref: gatilho, type: 'button', class: 'btn-icone', 'aria-label': rotulo, 'aria-haspopup': 'true', 'aria-expanded': String(aberto), title: rotulo,
      onClick: (e) => { e.stopPropagation(); setAberto((a) => !a); },
    }, icone('mais')),
    aberto ? el('div', { ref: caixa, class: 'menu-flutuante', role: 'group', 'aria-label': rotulo, style: { top: pos.top, left: pos.left } }, itens.map((item, i) => {
      const conteudo = [icone(item.icone), item.texto];
      return item.href
        ? el('a', { key: i, href: item.href, onClick: () => setAberto(false) }, conteudo)
        : el('button', { key: i, type: 'button', onClick: () => { setAberto(false); if (gatilho.current) gatilho.current.focus({ preventScroll: true }); item.aoClicar(); } }, conteudo);
    })) : null);
}

export function baixarArquivo(nome, bytes, tipo, mensagem) {
  const url = URL.createObjectURL(new Blob([bytes], { type: tipo }));
  const a = document.createElement('a');
  a.href = url;
  a.download = nome;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  aviso(mensagem + nome);
}
export const baixarPlanilha = (nome, bytes) => baixarArquivo(nome, bytes, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'Planilha gerada: ');
export const baixarApresentacao = (nome, bytes) => baixarArquivo(nome, bytes, 'application/vnd.openxmlformats-officedocument.presentationml.presentation', 'Apresentação gerada: ');
