import type { Mano } from '../../base/manos';

export interface Zona {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

/** Margin around the slider: with the hand in the air you cannot aim precisely. */
const MARGEN = 32;
/** The same as a share of its width: on a phone, the full margin would reach the buttons. */
const PARTE = 0.35;

/** Vertical dragging with a pinch, over a value from 0 (bottom) to 1 (top). */
export class Arrastre {
  private agarrada: { mano: number; y: number; valor: number } | undefined;

  get activo(): boolean {
    return this.agarrada !== undefined;
  }

  soltar(): void {
    this.agarrada = undefined;
  }

  /** `barra` is where it can be grabbed; `recorrido`, the pixels between 0 and 1. */
  actualizar(manos: readonly Mano[], barra: Zona, recorrido: number, valor: number): number {
    const sujeta = manos.find((m) => m.id === this.agarrada?.mano);
    if (!sujeta?.pellizco) this.agarrada = undefined;

    if (!this.agarrada) {
      const nueva = manos.find((m) => m.acabaDePellizcar && apunta(m, barra));
      if (!nueva) return valor;
      this.agarrada = { mano: nueva.id, y: nueva.agarre.y, valor };
      return valor;
    }
    // The hand's movement is added, so the slider does not jump when grabbed.
    const movido = (this.agarrada.y - sujeta!.agarre.y) / recorrido;
    return Math.min(1, Math.max(0, this.agarrada.valor + movido));
  }
}

export function apunta(mano: Mano, z: Zona): boolean {
  const { x, y } = mano.cursor;
  const margen = Math.min(MARGEN, (z.right - z.left) * PARTE);
  return (
    x >= z.left - margen && x <= z.right + margen && y >= z.top - margen && y <= z.bottom + margen
  );
}
