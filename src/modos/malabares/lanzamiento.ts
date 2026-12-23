/** Todo el modo mide distancias en altos de imagen y velocidades en altos por segundo. */
export interface Vector {
  x: number;
  y: number;
}

/** Unas seis veces menos que la real: hacen falta tiempo y margen para volver a cogerla. */
export const GRAVEDAD = 2.2;
/**
 * Cuánto del movimiento se mira al soltar. Mucha gente sube la mano, la para y abre los dedos, y
 * la cámara aún tarda en verlos abiertos.
 */
const MEMORIA = 300;
/** Lo que sube como poco cualquier lanzamiento: abrir los dedos siempre es lanzar, no dejar caer. */
const SUBIDA_MINIMA = 0.24;
/** La velocidad se mide entre dos posiciones separadas al menos esto: más juntas, manda el temblor. */
const SEPARACION = 40;
const LATERAL_MAXIMA = 1.1;
const SUBIENDO = 0.8;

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
    let mejor: Vector | undefined;
    this.muestras.forEach((_, i) => {
      const v = this.en(i);
      if (v && (!mejor || v.y < mejor.y)) mejor = v;
    });
    return mejor ?? { x: 0, y: 0 };
  }

  /** Si la última vez que se la vio iba hacia arriba con ganas: eso ya es un lanzamiento. */
  get subiendo(): boolean {
    const v = this.en(this.muestras.length - 1);
    return v !== undefined && v.y < -SUBIENDO;
  }

  private en(i: number): Vector | undefined {
    const fin = this.muestras[i];
    if (!fin) return;
    const inicio = this.muestras.slice(0, i).filter((m) => fin.t - m.t >= SEPARACION).at(-1);
    if (!inicio) return;
    const segundos = (fin.t - inicio.t) / 1000;
    return { x: (fin.x - inicio.x) / segundos, y: (fin.y - inicio.y) / segundos };
  }
}

/**
 * Convierte la velocidad de la mano en la de la pelota. Un gesto suave se respeta casi igual y
 * uno fuerte se frena, de modo que la pelota no se va por arriba. `subida` es el hueco que queda.
 */
export function lanzar(mano: Vector, subida: number): Vector {
  // Con la mano casi arriba del todo asoma un poco por el borde, pero da tiempo a cogerla.
  const maxima = Math.sqrt(2 * GRAVEDAD * Math.max(0.12, subida));
  const minima = Math.min(maxima, Math.sqrt(2 * GRAVEDAD * SUBIDA_MINIMA));
  const gesto = Math.max(0, -mano.y);
  const fuerza = maxima * Math.tanh((gesto * 0.8) / maxima);
  // De lado se frena lo mismo, para que salga en la dirección del gesto. El impulso mínimo es solo
  // hacia arriba: si también empujara de lado, un temblor la mandaría lejos.
  const lateral = gesto > 0 ? fuerza / gesto : 0.5;
  return { x: limitar(mano.x * lateral), y: -Math.max(minima, fuerza) };
}

function limitar(x: number): number {
  return Math.max(-LATERAL_MAXIMA, Math.min(LATERAL_MAXIMA, x));
}
