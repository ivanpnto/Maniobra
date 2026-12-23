import type { Punto } from './detector';

/** Retraso del suavizado en milisegundos: mucho con la mano quieta, casi nada al moverla. */
const CALMA = 90;
const RAPIDO = 20;
/** Distancia, en fracción del alto de la ventana, a partir de la que ya no se suaviza más. */
const SALTO = 0.08;

/** Pasa de la imagen a la ventana: espejo y recorte de `object-fit: cover`. */
export function aVentana(p: Punto, imagen: Medidas, ventana: Medidas): Punto {
  const escala = Math.max(ventana.ancho / imagen.ancho, ventana.alto / imagen.alto);
  return {
    x: ventana.ancho / 2 + (0.5 - p.x) * imagen.ancho * escala,
    y: ventana.alto / 2 + (p.y - 0.5) * imagen.alto * escala,
  };
}

/** El camino contrario: de la ventana a la imagen. */
export function aImagen(p: Punto, imagen: Medidas, ventana: Medidas): Punto {
  const escala = Math.max(ventana.ancho / imagen.ancho, ventana.alto / imagen.alto);
  return {
    x: 0.5 - (p.x - ventana.ancho / 2) / (imagen.ancho * escala),
    y: 0.5 + (p.y - ventana.alto / 2) / (imagen.alto * escala),
  };
}

/** Parte de la imagen que se ve en la ventana, de 0 a 1 y sin espejo. */
export interface Zona {
  izquierda: number;
  derecha: number;
  arriba: number;
  abajo: number;
}

/** La cámara se recorta para llenar la ventana: sus bordes no son los de la imagen. */
export function zonaVisible(imagen: Medidas, ventana: Medidas): Zona {
  // La imagen se ve en espejo: su izquierda es la derecha de la ventana.
  const a = aImagen({ x: ventana.ancho, y: 0 }, imagen, ventana);
  const b = aImagen({ x: 0, y: ventana.alto }, imagen, ventana);
  return { izquierda: a.x, derecha: b.x, arriba: a.y, abajo: b.y };
}

export interface Medidas {
  ancho: number;
  alto: number;
}

/**
 * Acerca el cursor a su destino en cada imagen de pantalla. Así se mueve a 60 img/s
 * aunque la cámara entregue menos, y el temblor pequeño se filtra más que el gesto.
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
