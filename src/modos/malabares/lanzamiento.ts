/** The whole mode measures distances in image heights and speeds in heights per second. */
export interface Vector {
  x: number;
  y: number;
}

/** About six times weaker than the real one: catching it again takes time and margin. */
export const GRAVEDAD = 2.2;
/**
 * How much of the movement is considered on release. Many people raise the hand, stop it and open
 * the fingers, and the camera still takes a while to see them open.
 */
const MEMORIA = 300;
/** The least any throw rises: opening the fingers is always throwing, not dropping. */
const SUBIDA_MINIMA = 0.24;
/** Speed is measured between positions at least this far apart: any closer, tremor dominates. */
const SEPARACION = 40;
const LATERAL_MAXIMA = 1.1;
const SUBIENDO = 0.8;

/** The latest positions of a hand, to know how fast it throws. */
export class Rastro {
  private muestras: (Vector & { t: number })[] = [];

  /** `t`, in milliseconds. */
  anotar(x: number, y: number, t: number): void {
    this.muestras.push({ x, y, t });
    this.muestras = this.muestras.filter((m) => t - m.t <= MEMORIA);
  }

  /**
   * The moment when the hand was rising fastest. The last one is no good: by the time the fingers
   * are seen open, the hand is already slowing down and every throw would come out weak.
   */
  velocidad(): Vector {
    let mejor: Vector | undefined;
    this.muestras.forEach((_, i) => {
      const v = this.en(i);
      if (v && (!mejor || v.y < mejor.y)) mejor = v;
    });
    return mejor ?? { x: 0, y: 0 };
  }

  /** Whether it was clearly going up when last seen: that already is a throw. */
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
 * Turns the speed of the hand into that of the ball. A gentle gesture is kept almost as is and
 * a strong one is slowed, so the ball does not leave through the top. `subida` is the room left.
 */
export function lanzar(mano: Vector, subida: number): Vector {
  // With the hand almost at the top it peeks over the edge, but there is time to catch it.
  const maxima = Math.sqrt(2 * GRAVEDAD * Math.max(0.12, subida));
  const minima = Math.min(maxima, Math.sqrt(2 * GRAVEDAD * SUBIDA_MINIMA));
  const gesto = Math.max(0, -mano.y);
  const fuerza = maxima * Math.tanh((gesto * 0.8) / maxima);
  // Sideways it slows by the same amount, to follow the direction of the gesture. The minimum push
  // is only upwards: if it also pushed sideways, a tremor would send it far away.
  const lateral = gesto > 0 ? fuerza / gesto : 0.5;
  return { x: limitar(mano.x * lateral), y: -Math.max(minima, fuerza) };
}

function limitar(x: number): number {
  return Math.max(-LATERAL_MAXIMA, Math.min(LATERAL_MAXIMA, x));
}
