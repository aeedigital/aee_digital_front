'use client';
import { useRef, useState } from 'react';
import { AEE } from '../aee.js';
import { botao, campoRotulado, el } from '../ui/h.js';

// usuário e senha da casa (ou do coordenador/administrador)
export function Entrada({ ctx }) {
  const [erro, setErro] = useState('');
  const [enviando, setEnviando] = useState(false);
  const usuario = useRef(null), senha = useRef(null);
  const enviar = async (e) => {
    e.preventDefault();
    setErro('');
    if (!usuario.current.value.trim() || !senha.current.value) { setErro('Informe usuário e senha.'); return; }
    setEnviando(true);
    try {
      await ctx.entrarComSenha(usuario.current.value.trim(), senha.current.value);
    } catch (x) {
      senha.current.value = '';
      setErro(x && x.status === 401 ? 'Usuário ou senha inválidos.' : (x && x.message) || 'Não foi possível entrar.');
      setEnviando(false);
      senha.current.focus();
    }
  };
  return el('section', { class: 'entrada' },
    el('span', { class: 'marca-sinal marca-grande', 'aria-hidden': 'true' }, 'AD'),
    el('h1', {}, 'Cadastro anual'),
    el('p', { class: 'sub' }, 'Aliança Espírita Evangélica. Entre com o usuário e a senha da sua casa espírita, recebidos do coordenador regional.'),
    el('form', { class: 'cartao form-entrada', novalidate: true, onSubmit: enviar },
      campoRotulado('Usuário', el('input', { ref: usuario, type: 'text', class: 'campo', id: 'login-usuario', autocomplete: 'username', autocapitalize: 'none', spellcheck: 'false', required: true })),
      campoRotulado('Senha', el('input', { ref: senha, type: 'password', class: 'campo', id: 'login-senha', autocomplete: 'current-password', required: true })),
      el('p', { class: 'erro-campo', role: 'alert', hidden: !erro }, erro),
      el('button', { type: 'submit', class: 'btn btn-cta btn-grande', disabled: enviando }, 'Entrar')));
}

export function NaoEncontrado({ ctx }) {
  return el('section', { class: 'vidro caixa-centro' }, el('h1', {}, 'Não encontramos esta página'),
    el('p', {}, 'O endereço pode estar incompleto ou o centro pode não existir mais.'),
    botao('Voltar ao início', () => ctx.ir(window.location.hash === '#/entrar' ? '#/entrar' : AEE.inicioDe(ctx.sessao)), 'cta'));
}
