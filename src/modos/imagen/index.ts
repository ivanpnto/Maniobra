import type { Modo } from '../../base/modo';
import { Barra } from './barra';
import './estilos.css';
import { EFECTOS, Filtro, ORIGINAL, type Ajustes, type Efecto } from './filtro';

const NOMBRES: Record<Efecto, string> = {
  comic: 'Cómic',
  pixelado: 'Pixelado',
  termica: 'Térmica',
};

export function crear(): Modo {
  const lienzo = document.createElement('canvas');
  lienzo.className = 'imagen-lienzo';
  const brillo = new Barra('Brillo', 'izquierda');
  const saturacion = new Barra('Saturación', 'derecha');

  let efecto: Efecto | undefined;
  let viendoOriginal = false;

  const filtros = grupo('imagen-filtros');
  const botones = EFECTOS.map((e) => {
    const b = boton(NOMBRES[e], () => {
      // Pellizcar el filtro activo lo quita: no hace falta un botón «Ninguno».
      efecto = efecto === e ? undefined : e;
      viendoOriginal = false;
      marcar();
    });
    filtros.append(b);
    return b;
  });
  const acciones = grupo('imagen-acciones');
  const original = boton('Ver original', () => {
    viendoOriginal = !viendoOriginal;
    marcar();
  });
  const restablecer = boton('Restablecer', () => {
    brillo.restablecer();
    saturacion.restablecer();
    efecto = undefined;
    viendoOriginal = false;
    marcar();
  });
  acciones.append(original, restablecer);

  function marcar(): void {
    botones.forEach((b, i) => b.setAttribute('aria-pressed', String(EFECTOS[i] === efecto)));
    original.setAttribute('aria-pressed', String(viendoOriginal));
  }
  marcar();

  let filtro: Filtro | undefined;
  let video: HTMLVideoElement;
  let ultimaImagen = -1;
  let dibujados = ORIGINAL;

  return {
    iniciar(contexto) {
      video = contexto.video;
      filtro = new Filtro(lienzo);
      contexto.contenedor.append(
        lienzo,
        brillo.elemento,
        saturacion.elemento,
        filtros,
        acciones,
      );
    },
    actualizar(manos) {
      brillo.actualizar(manos);
      saturacion.actualizar(manos);
    },
    dibujar() {
      const ajustes: Ajustes = viendoOriginal
        ? ORIGINAL
        : { brillo: brillo.valor, saturacion: saturacion.valor, efecto };
      const nueva = video.currentTime !== ultimaImagen;
      if (!filtro || (!nueva && iguales(ajustes, dibujados))) return;
      if (nueva) filtro.cargar(video);
      ultimaImagen = video.currentTime;
      dibujados = ajustes;
      filtro.dibujar(ajustes);
    },
    destruir() {
      filtro?.destruir();
    },
  };
}

function iguales(a: Ajustes, b: Ajustes): boolean {
  return a.brillo === b.brillo && a.saturacion === b.saturacion && a.efecto === b.efecto;
}

function grupo(clase: string): HTMLElement {
  const elemento = document.createElement('div');
  elemento.className = clase;
  return elemento;
}

function boton(texto: string, alPulsar: () => void): HTMLButtonElement {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'imagen-boton';
  b.dataset.pellizco = '';
  b.textContent = texto;
  b.addEventListener('click', alPulsar);
  return b;
}
