/** Todo el modo mide distancias en altos de imagen y velocidades en altos por segundo. */
export interface Vector {
  x: number;
  y: number;
}

/** Unas seis veces menos que la real: hacen falta tiempo y margen para volver a cogerla. */
export const GRAVEDAD = 2.2;
/** Cuánto del movimiento se mira al soltar. Los dedos se ven abiertos algo después de abrirse. */
const MEMORIA = 140;
/** La velocidad se mide entre dos posiciones separadas al menos esto: más juntas, manda el temblor. */
const SEPARACION = 40;
const LATERAL_MAXIMA = 1.1;

/** Las últimas posiciones de una mano, para saber con qué velocidad lanza. */
export class Rastro {
  private muestras: (Vector & { t: number })[] = [];

  /** `t`, en milisegundos. */
  anotar(x: number, y: number, t: number): void {
    this.muestras.push({ x, y, t });
    this.muestras = this.muestras.filter((m) => t - m.t <= MEMORIA);
  }

  /**
   * El momento en que la mano subía más deprisa. No vale el último: al detectar que los dedos
   * se han abierto, la mano ya está frenando y todos los lanzamientos saldrían flojos.
   */
  velocidad(): Vector {
    let mejor: Vector = { x: 0, y: Infinity };
    this.muestras.forEach((fin, i) => {
      const inicio = this.muestras.slice(0, i).filter((m) => fin.t - m.t >= SEPARACION).at(-1);
      if (!inicio) return;
      const segundos = (fin.t - inicio.t) / 1000;
      const v = { x: (fin.x - inicio.x) / segundos, y: (fin.y - inicio.y) / segundos };
      if (v.y < mejor.y) mejor = v;
    });
    return mejor.y === Infinity ? { x: 0, y: 0 } : mejor;
  }
}

/**
 * Convierte la velocidad de la mano en la de la pelota. Un gesto suave se respeta casi igual y
 * uno fuerte se frena, de modo que la pelota nunca sube más de `subida`.
 */
export function lanzar(mano: Vector, subida: number): Vector {
  if (mano.y >= 0) return { x: limitar(mano.x), y: mano.y * 0.5 };
  const maxima = Math.sqrt(2 * GRAVEDAD * Math.max(0.05, subida));
  const y = -maxima * Math.tanh((-mano.y * 0.8) / maxima);
  // De lado se frena lo mismo: así la pelota sale en la dirección del gesto.
  return { x: limitar(mano.x * (y / mano.y)), y };
}

function limitar(x: number): number {
  return Math.max(-LATERAL_MAXIMA, Math.min(LATERAL_MAXIMA, x));
}
