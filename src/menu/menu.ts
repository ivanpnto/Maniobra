import type { FichaModo } from '../modos/catalogo';

export function crearMenu(catalogo: FichaModo[], elegir: (ficha: FichaModo) => void): HTMLElement {
  const menu = document.createElement('nav');
  menu.id = 'menu';
  menu.setAttribute('aria-label', 'Modos');
  for (const ficha of catalogo) {
    const boton = document.createElement('button');
    boton.type = 'button';
    boton.className = 'tarjeta';
    boton.dataset.pellizco = '';
    const nombre = document.createElement('strong');
    nombre.textContent = ficha.nombre;
    const texto = document.createElement('span');
    texto.textContent = ficha.descripcion;
    boton.append(nombre, texto);
    boton.addEventListener('click', () => elegir(ficha));
    menu.append(boton);
  }
  return menu;
}
