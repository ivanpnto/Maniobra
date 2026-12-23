import type { ManoDetectada, PuntoMano } from '../src/base/detector';

/** Schematic hand centered at (x, y); `apertura` separates thumb and index. */
export function mano(x: number, y: number, derecha: number, apertura = 0.1): ManoDetectada {
  const puntos: PuntoMano[] = Array.from({ length: 21 }, () => ({ x, y, z: 0 }));
  puntos[0] = { x, y: y + 0.1, z: 0 };
  puntos[9] = { x, y: y - 0.1, z: 0 };
  puntos[4] = { x, y: y - 0.15, z: 0 };
  puntos[8] = { x: x + apertura, y: y - 0.15, z: 0 };
  return { puntos, derecha };
}
