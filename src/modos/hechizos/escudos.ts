import type { Mano } from '../../base/manos';
import { Invocacion } from './invocacion';
import type { EscudoVisible } from './luz';
import { medirPalma } from './palma';

/** Maximum speed at which the hand counts as still, in palms per second. */
const QUIETA = 2.5;
/** Milliseconds the shield takes to catch up with the hand. */
const RETRASO = 45;
/** Radius in palms: just enough to stick out beyond the fingers. */
const RADIO = 1.7;

/** Milliseconds the shield vibrates after a hit. */
const VIBRAR = 550;

interface Escudo extends EscudoVisible {
  invocacion: Invocacion;
}

/** One shield per hand, in front of the palm. */
export class Escudos {
  private porMano = new Map<number, Escudo>();

  /** `ocupada` tells whether a hand is already holding another spell. */
  actualizar(
    manos: readonly Mano[],
    aspecto: number,
    dt: number,
    ocupada: (id: number) => boolean = () => false,
  ): readonly EscudoVisible[] {
    for (const mano of manos) {
      const palma = medirPalma(mano, aspecto);
      const gesto = palma.abierta && !ocupada(mano.id);
      const radio = palma.tamano * RADIO;
      let e = this.porMano.get(mano.id);
      if (!e) {
        if (!gesto) continue;
        const { x, y, angulo } = palma;
        e = {
          id: mano.id, x, y, angulo, radio, golpe: 0, anguloGolpe: 0, carga: 0, fuerza: 0,
          invocacion: new Invocacion(),
        };
        this.porMano.set(mano.id, e);
      }
      const avance = 1 - Math.exp(-dt / RETRASO);
      const dx = (palma.x - e.x) * avance;
      const dy = (palma.y - e.y) * avance;
      const velocidad = dt > 0 ? (Math.hypot(dx * aspecto, dy) / palma.tamano / dt) * 1000 : 0;
      e.x += dx;
      e.y += dy;
      e.radio += (radio - e.radio) * avance;
      e.angulo += giroCorto(palma.angulo - e.angulo) * avance;
      e.invocacion.actualizar(gesto, velocidad < QUIETA, dt);
    }
    for (const [id, e] of this.porMano) {
      // If the hand disappears, the shield fades where it was.
      if (!manos.some((m) => m.id === id)) e.invocacion.actualizar(false, false, dt);
      e.golpe = Math.max(0, e.golpe - dt / VIBRAR);
      e.carga = e.invocacion.carga;
      e.fuerza = e.invocacion.fuerza;
      if (e.invocacion.terminado) this.porMano.delete(id);
    }
    return [...this.porMano.values()];
  }

  /** `angulo`, where the hit comes from, seen from the center of the shield. */
  golpear(id: number, angulo: number, fuerza: number): void {
    const e = this.porMano.get(id);
    if (e) Object.assign(e, { golpe: fuerza, anguloGolpe: angulo });
  }
}

/** Between -π and π: going from 359° to 1°, the shield does not spin all the way round. */
function giroCorto(angulo: number): number {
  return Math.atan2(Math.sin(angulo), Math.cos(angulo));
}
