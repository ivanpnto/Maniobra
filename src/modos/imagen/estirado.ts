import type { Mano } from '../../base/manos';
import type { Zona } from './arrastre';

/** A frame whose diagonal is below this fraction of the window height closes on release. */
const CIERRE = 0.15;

/** Rectangle between two hands pinching in the air at the same time. */
export class Estirado {
  /** Hands whose pinch started away from the controls. */
  private libres = new Set<number>();

  soltar(): void {
    this.libres.clear();
  }

  /** `libre` tells whether the hand is far from buttons and sliders. */
  actualizar(manos: readonly Mano[], libre: (mano: Mano) => boolean): Zona | undefined {
    const sujetas = manos.filter(
      (m) => m.pellizco && (this.libres.has(m.id) || (m.acabaDePellizcar && libre(m))),
    );
    this.libres = new Set(sujetas.map((m) => m.id));
    const [a, b] = sujetas;
    if (!a || !b) return undefined;
    return {
      left: Math.min(a.agarre.x, b.agarre.x),
      right: Math.max(a.agarre.x, b.agarre.x),
      top: Math.min(a.agarre.y, b.agarre.y),
      bottom: Math.max(a.agarre.y, b.agarre.y),
    };
  }
}

/** Bringing the hands together before releasing is how the frame is removed. */
export function esCierre(zona: Zona, altoVentana: number): boolean {
  return Math.hypot(zona.right - zona.left, zona.bottom - zona.top) < altoVentana * CIERRE;
}
