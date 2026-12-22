import type { Mano } from '../../base/manos';

export interface Zona {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

/** Margen alrededor de la barra: con la mano en el aire no se apunta con precisión. */
const MARGEN = 32;

/** Arrastre vertical con el pellizco, sobre un valor de 0 (abajo) a 1 (arriba). */
export class Arrastre {
  private agarrada: { mano: number; y: number; valor: number } | undefined;

  get activo(): boolean {
    return this.agarrada !== undefined;
  }

  soltar(): void {
    this.agarrada = undefined;
  }

  /** `barra` es donde se puede agarrar; `recorrido`, los píxeles entre 0 y 1. */
  actualizar(manos: readonly Mano[], barra: Zona, recorrido: number, valor: number): number {
    const sujeta = manos.find((m) => m.id === this.agarrada?.mano);
    if (!sujeta?.pellizco) this.agarrada = undefined;

    if (!this.agarrada) {
      const nueva = manos.find((m) => m.acabaDePellizcar && apunta(m, barra));
      if (!nueva) return valor;
      this.agarrada = { mano: nueva.id, y: nueva.agarre.y, valor };
      return valor;
    }
    // Se suma lo que se ha movido la mano, así la barra no salta al agarrarla.
    const movido = (this.agarrada.y - sujeta!.agarre.y) / recorrido;
    return Math.min(1, Math.max(0, this.agarrada.valor + movido));
  }
}

export function apunta(mano: Mano, z: Zona): boolean {
  const { x, y } = mano.cursor;
  return (
    x >= z.left - MARGEN && x <= z.right + MARGEN && y >= z.top - MARGEN && y <= z.bottom + MARGEN
  );
}
