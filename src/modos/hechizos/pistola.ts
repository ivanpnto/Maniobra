import type { Mano } from '../../base/manos';

/**
 * Distance from the thumb to the line of the index, in palms. In real photos it is between 0.58
 * and 0.72 with the thumb up, and between 0.11 and 0.14 with it against the index.
 */
const LEVANTADO = 0.5;
/** Shoots on dropping to this share of how high it was: it works for any hand. */
const BAJADO = 0.6;
/** Milliseconds aiming before it is armed: forming the gesture does not shoot. */
const ARMAR = 180;
/** A detection failure shorter than this does not disarm it. */
const GRACIA = 150;
/** Lowering the thumb also moves the index: aiming lags slightly so the shot is not deflected. */
const RETRASO = 60;

export interface Punteria {
  /** Tip of the pointing fingers, from 0 to 1 relative to the image and not mirrored. */
  x: number;
  y: number;
  /** Direction in radians, with the image at its real proportions. */
  angulo: number;
  tamano: number;
  /** With two fingers the shot is bigger and slower. */
  doble: boolean;
}

export interface Pistola extends Punteria {
  armada: boolean;
  /** Only true in the frame in which the thumb drops. */
  dispara: boolean;
}

/** Reads the gesture of a single hand. `pulgar` is the distance measured by LEVANTADO. */
export function medirPistola(
  { puntos }: Mano,
  aspecto: number,
): (Punteria & { pulgar: number }) | undefined {
  const x = (i: number) => puntos[i]!.x * aspecto;
  const y = (i: number) => puntos[i]!.y;
  const d = (a: number, b: number) => Math.hypot(x(a) - x(b), y(a) - y(b));
  const tamano = Math.max(d(0, 9), d(5, 17));
  const estirado = (punta: number, nudillo: number) => d(punta, 0) / d(nudillo, 0);
  if (!(tamano > 0)) return;
  if (estirado(8, 6) < 1.15 || estirado(16, 14) > 0.9 || estirado(20, 18) > 0.9) return;

  const doble = estirado(12, 10) > 1.1;
  const angulo = Math.atan2(y(8) - y(5), x(8) - x(5));
  const pulgar =
    Math.abs(Math.cos(angulo) * (y(4) - y(5)) - Math.sin(angulo) * (x(4) - x(5))) / tamano;
  return {
    x: doble ? (puntos[8]!.x + puntos[12]!.x) / 2 : puntos[8]!.x,
    y: doble ? (y(8) + y(12)) / 2 : y(8),
    angulo,
    tamano,
    doble,
    pulgar,
  };
}

interface Estado extends Pistola {
  tiempo: number;
  perdido: number;
  /** The highest the thumb has been since the last shot. */
  maximo: number;
}

/** The thumb is the trigger: it must be raised again to shoot once more. */
export class Pistolas {
  private porMano = new Map<number, Estado>();

  /** Hands that cannot cast another spell. */
  ocupada(id: number): boolean {
    return this.porMano.has(id);
  }

  /** `ocupada` tells whether a hand is already holding another spell. */
  actualizar(
    manos: readonly Mano[],
    aspecto: number,
    dt: number,
    ocupada: (id: number) => boolean = () => false,
  ): readonly Pistola[] {
    for (const [id, p] of this.porMano) {
      p.dispara = false;
      p.perdido += dt;
      if (p.perdido > GRACIA || ocupada(id)) this.porMano.delete(id);
    }
    for (const mano of manos) {
      const gesto = ocupada(mano.id) ? undefined : medirPistola(mano, aspecto);
      if (!gesto) continue;
      const { pulgar, ...punteria } = gesto;
      let p = this.porMano.get(mano.id);
      if (!p) {
        // Pointing without the thumb is something else: it must be raised to start.
        if (pulgar < LEVANTADO) continue;
        p = { ...punteria, armada: false, dispara: false, tiempo: 0, perdido: 0, maximo: 0 };
        this.porMano.set(mano.id, p);
      }
      p.perdido = 0;
      const avance = 1 - Math.exp(-dt / RETRASO);
      const giro = gesto.angulo - p.angulo;
      p.angulo += Math.atan2(Math.sin(giro), Math.cos(giro)) * avance;
      p.x += (gesto.x - p.x) * avance;
      p.y += (gesto.y - p.y) * avance;
      p.tamano += (gesto.tamano - p.tamano) * avance;

      if (pulgar >= LEVANTADO) {
        p.tiempo += dt;
        p.maximo = Math.max(p.maximo, Math.min(pulgar, 0.75));
        if (p.tiempo >= ARMAR) p.armada = true;
      }
      // With the trigger halfway, the type of shot does not change.
      if (pulgar >= LEVANTADO || !p.armada) p.doble = gesto.doble;
      if (p.armada && pulgar < p.maximo * BAJADO) {
        p.dispara = true;
        p.armada = false;
        // The gesture is already formed: a moment up is enough to repeat.
        p.tiempo = ARMAR * 0.7;
        p.maximo = 0;
      }
    }
    return [...this.porMano.values()];
  }
}
