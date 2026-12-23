import type { Mano } from '../../base/manos';
import { Llama, type Gesto } from './llama';
import type { FuegoVisible } from './luz';
import { medirPalma, type Palma } from './palma';

/** Milliseconds the fire takes to catch up with the hand. */
const RETRASO = 45;
/** The flame leans with the speed, and takes longer to straighten up than to move. */
const RETRASO_VIENTO = 160;

interface Fuego extends FuegoVisible {
  llama: Llama;
}

/** One flame per hand. */
export class Fuegos {
  private porMano = new Map<number, Fuego>();

  /** Hands that cannot summon a shield. */
  ocupada(id: number): boolean {
    return this.porMano.get(id)?.llama.activa ?? false;
  }

  /** `ocupada` tells whether a hand is already holding another spell. */
  actualizar(
    manos: readonly Mano[],
    aspecto: number,
    dt: number,
    ocupada: (id: number) => boolean = () => false,
  ): readonly FuegoVisible[] {
    for (const mano of manos) {
      const palma = medirPalma(mano, aspecto);
      let f = this.porMano.get(mano.id);
      if (!f) {
        if (!palma.puno || ocupada(mano.id)) continue;
        f = {
          x: palma.x, y: palma.y, radio: palma.tamano, viento: 0,
          carga: 0, fuerza: 0, semilla: mano.id * 7.3, llama: new Llama(),
        };
        this.porMano.set(mano.id, f);
      }
      const avance = 1 - Math.exp(-dt / RETRASO);
      const dx = (palma.x - f.x) * avance;
      f.x += dx;
      f.y += (palma.y - f.y) * avance;
      f.radio += (palma.tamano - f.radio) * avance;
      const velocidad = dt > 0 ? ((dx * aspecto) / f.radio / dt) * 1000 : 0;
      const viento = Math.max(-1, Math.min(1, -velocidad * 0.16));
      f.viento += (viento - f.viento) * (1 - Math.exp(-dt / RETRASO_VIENTO));
      f.llama.actualizar(ocupada(mano.id) ? 'otro' : gestoDe(mano, palma, f.llama.encendida), dt);
    }
    for (const [id, f] of this.porMano) {
      if (!manos.some((m) => m.id === id)) f.llama.actualizar('ausente', dt);
      f.carga = f.llama.carga;
      f.fuerza = f.llama.fuerza;
      if (f.llama.terminada) this.porMano.delete(id);
    }
    return [...this.porMano.values()];
  }
}

function gestoDe(mano: Mano, palma: Palma, encendida: boolean): Gesto {
  if (palma.puno) return 'puno';
  // Staying lit requires less than lighting up: this avoids flickering near the limit.
  const sostiene = palma.sosten > (encendida ? 0.3 : 0.5);
  return palma.suelta && sostiene && !mano.pellizco ? 'palma' : 'otro';
}
