import type { Mano } from '../../base/manos';

/** De qué dedo cuelga cada parte. El corazón sostiene el cuerpo entero. */
export type Dedo = 'pulgar' | 'indice' | 'corazon' | 'anular' | 'menique';

export interface Tirones {
  /** Base de los dedos, en altos de imagen. No se mueve al doblarlos. */
  x: number;
  y: number;
  /** Inclinación de la mano, entre -90° y 90° en radianes: vale con los dedos arriba o abajo. */
  giro: number;
  tamano: number;
  /** De 0, estirado, a 1, doblado. */
  dedos: Record<Dedo, number>;
  /** Lo que sube la punta del índice y del meñique sobre su base, en palmas. */
  alturas: { indice: number; menique: number };
  puntas: Record<Dedo, { x: number; y: number }>;
  /** Hacia dónde cae el índice: 1 si está a la derecha de la imagen, -1 si a la izquierda. */
  lado: 1 | -1;
}

const LARGOS = {
  indice: [8, 6],
  corazon: [12, 10],
  anular: [16, 14],
  menique: [20, 18],
} as const;

/** Lee la mano como si fuera la cruceta de la que cuelga una marioneta. */
export function medirTirones({ puntos }: Mano, aspecto: number): Tirones {
  const p = puntos.map(({ x, y }) => ({ x: x * aspecto, y }));
  const d = (a: number, b: number) =>
    Math.hypot(p[a]!.x - p[b]!.x, p[a]!.y - p[b]!.y) || 1e-6;
  const tamano = Math.max(d(0, 9), d(5, 17));
  // Lo lejos que está la punta de la muñeca, comparada con su nudillo: no depende del giro. En
  // fotos reales pasa de 1,05 estirado y baja de 0,76 recogido: una mano relajada no tira.
  const doblez = ([punta, nudillo]: readonly [number, number]) =>
    entre01((1.05 - d(punta, 0) / d(nudillo, 0)) / 0.3);
  return {
    x: (p[5]!.x + p[17]!.x) / 2,
    y: (p[5]!.y + p[17]!.y) / 2,
    // El seno pliega el giro: pasar la mano de arriba abajo no le da la vuelta al muñeco.
    giro: Math.asin((p[9]!.x - p[0]!.x) / d(9, 0)),
    tamano,
    dedos: {
      // El pulgar no se dobla hacia la muñeca: se cierra sobre la palma.
      pulgar: entre01((0.65 - d(4, 9) / tamano) / 0.3),
      indice: doblez(LARGOS.indice),
      corazon: doblez(LARGOS.corazon),
      anular: doblez(LARGOS.anular),
      menique: doblez(LARGOS.menique),
    },
    alturas: {
      indice: (p[5]!.y - p[8]!.y) / tamano,
      menique: (p[17]!.y - p[20]!.y) / tamano,
    },
    puntas: { pulgar: p[4]!, indice: p[8]!, corazon: p[12]!, anular: p[16]!, menique: p[20]! },
    lado: p[5]!.x >= p[17]!.x ? 1 : -1,
  };
}

/** Solo el índice estirado: así se señala un botón, y apenas ocurre moviendo la marioneta. */
export function senala({ dedos }: Tirones): boolean {
  return dedos.indice < 0.3 && Math.min(dedos.corazon, dedos.anular, dedos.menique) > 0.7;
}

function entre01(v: number): number {
  return Math.max(0, Math.min(1, v));
}
