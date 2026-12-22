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
    boton.disabled = !ficha.cargar;
    const nombre = document.createElement('strong');
    nombre.textContent = ficha.nombre;
    const texto = document.createElement('span');
    texto.textContent = ficha.cargar ? ficha.descripcion : 'Próximamente';
    boton.append(nombre, texto);
    boton.addEventListener('click', () => elegir(ficha));
    menu.append(boton);
  }
  return menu;
}
