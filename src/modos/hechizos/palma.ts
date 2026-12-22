import type { Mano } from '../../base/manos';

/** Punta y nudillo medio de índice, corazón, anular y meñique. */
const DEDOS = [[8, 6], [12, 10], [16, 14], [20, 18]] as const;

export interface Palma {
  /** Base de los dedos: el centro de la mano abierta. De 0 a 1 respecto a la imagen y sin espejo. */
  x: number;
  y: number;
  /** Tamaño de la palma en fracción del alto de la imagen. */
  tamano: number;
  /** Hacia dónde apuntan los dedos, en radianes. */
  angulo: number;
  /** Dedos estirados y palma hacia la cámara. */
  abierta: boolean;
  /** Los cuatro dedos recogidos. */
  puno: boolean;
  /** Los cuatro dedos fuera del puño, aunque no estén del todo estirados. */
  suelta: boolean;
}

export function medirPalma({ puntos, lado }: Mano, aspecto: number): Palma {
  const x = (i: number) => puntos[i]!.x * aspecto;
  const y = (i: number) => puntos[i]!.y;
  const d = (a: number, b: number) => Math.hypot(x(a) - x(b), y(a) - y(b));
  const tamano = Math.max(d(0, 9), d(5, 17));

  // Lo lejos que está cada punta de la muñeca, comparada con su nudillo. En fotos reales
  // sale entre 0,55 y 0,76 con el dedo recogido, y entre 1,05 y 1,40 con él estirado.
  const dedos = DEDOS.map(([punta, nudillo]) => d(punta, 0) / d(nudillo, 0));
  const estirados = dedos.every((e) => e > 1.15);
  // Giro de muñeca a índice y a meñique. Su signo distingue palma y dorso, y es opuesto en cada
  // mano; su tamaño dice cuánto mira la palma a la cámara (casi 0 si está de canto).
  const giro =
    ((x(5) - x(0)) * (y(17) - y(0)) - (y(5) - y(0)) * (x(17) - x(0))) / (tamano * tamano);
  const deFrente = (lado === 'derecha' ? -giro : giro) > 0.35;

  return {
    x: (puntos[5]!.x + puntos[17]!.x) / 2,
    y: (y(5) + y(17)) / 2,
    tamano,
    angulo: Math.atan2(y(9) - y(0), x(9) - x(0)),
    abierta: tamano > 0 && estirados && deFrente,
    puno: tamano > 0 && dedos.every((e) => e < 0.85),
    suelta: tamano > 0 && dedos.every((e) => e > 1),
  };
}
