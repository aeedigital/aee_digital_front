// Etiqueta que acompanha o mouse sobre os gráficos. Fica fora da árvore do React, como uma camada flutuante.
const elemento = () => {
  let d = document.getElementById('dica');
  if (!d) {
    d = document.createElement('div');
    d.id = 'dica';
    d.setAttribute('aria-hidden', 'true');
  }
  return d;
};
export function esconderDica() {
  const d = document.getElementById('dica');
  if (d) d.remove();
}
export function mostrarDica(no, texto, x, y) {
  const d = elemento();
  (no.closest('dialog') || document.body).append(d);
  d.textContent = texto;
  d.style.left = Math.min(x + 12, window.innerWidth - d.offsetWidth - 8) + 'px';
  d.style.top = Math.max(8, y - 34) + 'px';
}
// atributos para pôr em qualquer elemento que deve mostrar a etiqueta
export const dica = (texto) => ({
  onPointerMove: (e) => mostrarDica(e.currentTarget, texto, e.clientX, e.clientY),
  onPointerLeave: esconderDica,
});
