// Máscara enquanto digita; só mexe em números (telefone com + de fora do país fica como está).
import { AEE } from '../aee.js';

const MASCARAS = {
  cnpj: (n) => n.slice(0, 14).replace(/^(\d{2})(\d)/, '$1.$2').replace(/^(\d{2})\.(\d{3})(\d)/, '$1.$2.$3').replace(/\.(\d{3})(\d)/, '.$1/$2').replace(/(\d{4})(\d)/, '$1-$2'),
  cep: (n) => n.slice(0, 8).replace(/^(\d{5})(\d)/, '$1-$2'),
  tel: (n) => {
    n = n.slice(0, 11);
    if (n.length <= 2) return n ? '(' + n : '';
    if (n.length <= 6) return '(' + n.slice(0, 2) + ') ' + n.slice(2);
    if (n.length <= 10) return '(' + n.slice(0, 2) + ') ' + n.slice(2, 6) + '-' + n.slice(6);
    return '(' + n.slice(0, 2) + ') ' + n.slice(2, 7) + '-' + n.slice(7);
  },
};
export const temMascara = (tipo) => !!MASCARAS[tipo];
AEE.aplicarMascara = (tipo, texto) => {
  const m = MASCARAS[tipo];
  if (!m || (tipo === 'tel' && /^\s*\+/.test(texto))) return texto;
  return m(String(texto).replace(/\D/g, ''));
};
