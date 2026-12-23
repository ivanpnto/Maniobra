import type { Mano } from '../../base/manos';
import type { Lado } from '../../base/seguimiento';

/** Tip and middle knuckle of the index, middle, ring and little fingers. */
const DEDOS = [[8, 6], [12, 10], [16, 14], [20, 18]] as const;

export interface Palma {
  /** Base of the fingers: the center of the open hand. From 0 to 1 in the image, not mirrored. */
  x: number;
  y: number;
  /** Palm size as a fraction of the image height. */
  tamano: number;
  /** Where the fingers point, in radians. */
  angulo: number;
  /** Fingers extended and palm facing the camera. */
  abierta: boolean;
  /** All four fingers curled. */
  puno: boolean;
  /** At least three fingers out of the fist, even if not fully extended. */
  suelta: boolean;
  /**
   * Whether the palm could hold something: in real photos, about 1 when it faces the camera or
   * upwards, 0 when it faces downwards and -1 when the back of the hand shows.
   */
  sosten: number;
}

export function medirPalma({ puntos, lado }: Mano, aspecto: number): Palma {
  const x = (i: number) => puntos[i]!.x * aspecto;
  const y = (i: number) => puntos[i]!.y;
  const d = (a: number, b: number) => Math.hypot(x(a) - x(b), y(a) - y(b));
  const tamano = Math.max(d(0, 9), d(5, 17));

  // How far each tip is from the wrist, compared with its knuckle. In real photos it is
  // between 0.55 and 0.76 with the finger curled, and between 1.05 and 1.40 when extended.
  const dedos = DEDOS.map(([punta, nudillo]) => d(punta, 0) / d(nudillo, 0));
  const estirados = dedos.every((e) => e > 1.15);
  // Turn from wrist to index and little finger. Its sign tells palm from back, and is opposite in
  // each hand; its size tells how much the palm faces the camera (almost 0 when edge-on).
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
    suelta: tamano > 0 && dedos.filter((e) => e > 0.95).length >= 3,
    sosten: medirSosten(puntos, lado, aspecto),
  };
}

/** Adds how much the palm faces up and towards the camera, from its perpendicular. */
function medirSosten(puntos: Mano['puntos'], lado: Lado, aspecto: number): number {
  const desdeMuneca = (i: number) => {
    const p = puntos[i]!;
    const m = puntos[0]!;
    return { x: (p.x - m.x) * aspecto, y: p.y - m.y, z: (p.z - m.z) * aspecto };
  };
  const a = desdeMuneca(5);
  const b = desdeMuneca(17);
  const x = a.y * b.z - a.z * b.y;
  const y = a.z * b.x - a.x * b.z;
  const z = a.x * b.y - a.y * b.x;
  const largo = Math.hypot(x, y, z);
  if (largo === 0) return 0;
  // The perpendicular comes out of the palm in the right hand and out of the back in the left.
  return ((lado === 'derecha' ? -1 : 1) * (y + z)) / largo;
}
