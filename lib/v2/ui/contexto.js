'use client';
import { createContext, useContext } from 'react';

// ctx: { estado, sessao, ir(hash), substituir(hash), redesenhar(), versao, sair(), entrarComSenha(usuario, senha), podeSair(depois) }
export const Contexto = createContext(null);
export const useCtx = () => useContext(Contexto);
