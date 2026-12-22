import type { Mano } from '../../base/manos';
import { Invocacion } from './invocacion';
import type { EscudoVisible } from './luz';
import { medirPalma } from './palma';

/** Velocidad máxima para considerar quieta la mano, en palmas por segundo. */
const QUIETA = 2.5;
/** Milisegundos que tarda el escudo en alcanzar a la mano. */
const RETRASO = 45;
/** Radio en palmas: lo justo para sobresalir de los dedos. */
const RADIO = 1.7;

/** Milisegundos que vibra el escudo tras un golpe. */
const VIBRAR = 550;

interface Escudo extends EscudoVisible {
  invocacion: Invocacion;
}

/** Un escudo por mano, delante de la palma. */
export class Escudos {
  private porMano = new Map<number, Escudo>();

  /** `ocupada` dice si una mano ya sostiene otro hechizo. */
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
      // Si la mano desaparece, el escudo se apaga donde estaba.
      if (!manos.some((m) => m.id === id)) e.invocacion.actualizar(false, false, dt);
      e.golpe = Math.max(0, e.golpe - dt / VIBRAR);
      e.carga = e.invocacion.carga;
      e.fuerza = e.invocacion.fuerza;
      if (e.invocacion.terminado) this.porMano.delete(id);
    }
    return [...this.porMano.values()];
  }

  /** `angulo`, de dónde llega el golpe, visto desde el centro del escudo. */
  golpear(id: number, angulo: number, fuerza: number): void {
    const e = this.porMano.get(id);
    if (e) Object.assign(e, { golpe: fuerza, anguloGolpe: angulo });
  }
}

/** Entre -π y π: al pasar de 359° a 1°, el escudo no da la vuelta entera. */
function giroCorto(angulo: number): number {
  return Math.atan2(Math.sin(angulo), Math.cos(angulo));
}
