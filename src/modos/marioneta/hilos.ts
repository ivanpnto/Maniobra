import type { Mano } from '../../base/manos';

/** Which finger each part hangs from. The middle finger holds the whole body. */
export type Dedo = 'pulgar' | 'indice' | 'corazon' | 'anular' | 'menique';

export interface Tirones {
  /** Base of the fingers, in image heights. It does not move when they bend. */
  x: number;
  y: number;
  /** Hand tilt, between -90° and 90° in radians: it works with the fingers up or down. */
  giro: number;
  tamano: number;
  /** From 0, extended, to 1, bent. */
  dedos: Record<Dedo, number>;
  /** How far the index and little fingertips rise above their base, in palms. */
  alturas: { indice: number; menique: number };
  puntas: Record<Dedo, { x: number; y: number }>;
  /** Which side the index falls on: 1 if on the right of the image, -1 if on the left. */
  lado: 1 | -1;
}

const LARGOS = {
  indice: [8, 6],
  corazon: [12, 10],
  anular: [16, 14],
  menique: [20, 18],
} as const;

/** Reads the hand as if it were the crossbar a puppet hangs from. */
export function medirTirones({ puntos }: Mano, aspecto: number): Tirones {
  const p = puntos.map(({ x, y }) => ({ x: x * aspecto, y }));
  const d = (a: number, b: number) =>
    Math.hypot(p[a]!.x - p[b]!.x, p[a]!.y - p[b]!.y) || 1e-6;
  const tamano = Math.max(d(0, 9), d(5, 17));
  // How far the tip is from the wrist, compared with its knuckle: it does not depend on the turn.
  // In real photos it is above 1.05 extended and below 0.76 curled: a relaxed hand does not pull.
  const doblez = ([punta, nudillo]: readonly [number, number]) =>
    entre01((1.05 - d(punta, 0) / d(nudillo, 0)) / 0.3);
  return {
    x: (p[5]!.x + p[17]!.x) / 2,
    y: (p[5]!.y + p[17]!.y) / 2,
    // The sine folds the turn: moving the hand from top to bottom does not flip the puppet.
    giro: Math.asin((p[9]!.x - p[0]!.x) / d(9, 0)),
    tamano,
    dedos: {
      // The thumb does not bend towards the wrist: it closes over the palm.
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

/** Only the index extended: that is how you point at a button, and it is rare while playing. */
export function senala({ dedos }: Tirones): boolean {
  return dedos.indice < 0.3 && Math.min(dedos.corazon, dedos.anular, dedos.menique) > 0.7;
}

function entre01(v: number): number {
  return Math.max(0, Math.min(1, v));
}
