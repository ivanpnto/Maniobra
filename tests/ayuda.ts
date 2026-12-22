import type { ManoDetectada, Punto } from '../src/base/detector';

/** Mano esquemática centrada en (x, y); `apertura` separa pulgar e índice. */
export function mano(x: number, y: number, derecha: number, apertura = 0.1): ManoDetectada {
  const puntos: Punto[] = Array.from({ length: 21 }, () => ({ x, y }));
  puntos[0] = { x, y: y + 0.1 };
  puntos[9] = { x, y: y - 0.1 };
  puntos[4] = { x, y: y - 0.15 };
  puntos[8] = { x: x + apertura, y: y - 0.15 };
  return { puntos, derecha };
}
