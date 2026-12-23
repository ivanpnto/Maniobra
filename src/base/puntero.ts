import type { Punto } from './detector';

/** Smoothing delay in milliseconds: long with a still hand, almost none when it moves. */
const CALMA = 90;
const RAPIDO = 20;
/** Distance, as a fraction of the window height, beyond which smoothing stops decreasing. */
const SALTO = 0.08;

/** From image to window: mirroring and `object-fit: cover` cropping. */
export function aVentana(p: Punto, imagen: Medidas, ventana: Medidas): Punto {
  const escala = Math.max(ventana.ancho / imagen.ancho, ventana.alto / imagen.alto);
  return {
    x: ventana.ancho / 2 + (0.5 - p.x) * imagen.ancho * escala,
    y: ventana.alto / 2 + (p.y - 0.5) * imagen.alto * escala,
  };
}

/** The opposite way: from window to image. */
export function aImagen(p: Punto, imagen: Medidas, ventana: Medidas): Punto {
  const escala = Math.max(ventana.ancho / imagen.ancho, ventana.alto / imagen.alto);
  return {
    x: 0.5 - (p.x - ventana.ancho / 2) / (imagen.ancho * escala),
    y: 0.5 + (p.y - ventana.alto / 2) / (imagen.alto * escala),
  };
}

/** Part of the image visible in the window, from 0 to 1 and not mirrored. */
export interface Zona {
  izquierda: number;
  derecha: number;
  arriba: number;
  abajo: number;
}

/** The camera is cropped to fill the window: its edges are not those of the image. */
export function zonaVisible(imagen: Medidas, ventana: Medidas): Zona {
  // The image is shown mirrored: its left is the right of the window.
  const a = aImagen({ x: ventana.ancho, y: 0 }, imagen, ventana);
  const b = aImagen({ x: 0, y: ventana.alto }, imagen, ventana);
  return { izquierda: a.x, derecha: b.x, arriba: a.y, abajo: b.y };
}

export interface Medidas {
  ancho: number;
  alto: number;
}

/**
 * Moves the cursor towards its target on every screen frame. It thus moves at 60 fps even
 * if the camera delivers fewer, and small tremors are filtered more than the gesture.
 */
export function suavizar(actual: Punto, destino: Punto, dt: number, altoVentana: number): Punto {
  const distancia = Math.hypot(destino.x - actual.x, destino.y - actual.y) / altoVentana;
  const retraso = CALMA + (RAPIDO - CALMA) * Math.min(1, distancia / SALTO);
  const avance = 1 - Math.exp(-dt / retraso);
  return {
    x: actual.x + (destino.x - actual.x) * avance,
    y: actual.y + (destino.y - actual.y) * avance,
  };
}
