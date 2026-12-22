import type { Mano } from '../../base/manos';
import type { Zona } from './arrastre';

/** Un marco con menos diagonal que esta fracción del alto de la ventana se cierra al soltarlo. */
const CIERRE = 0.15;

/** Rectángulo entre dos manos que pellizcan a la vez en el aire. */
export class Estirado {
  /** Manos cuyo pellizco empezó fuera de los controles. */
  private libres = new Set<number>();

  soltar(): void {
    this.libres.clear();
  }

  /** `libre` dice si la mano está lejos de botones y barras. */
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

/** Juntar las manos antes de soltar es la forma de quitar el marco. */
export function esCierre(zona: Zona, altoVentana: number): boolean {
  return Math.hypot(zona.right - zona.left, zona.bottom - zona.top) < altoVentana * CIERRE;
}
