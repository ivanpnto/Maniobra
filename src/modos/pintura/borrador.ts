import type { Lugar } from './pinceles';

/** Milisegundos con los dos puños cerrados. Menos borraría dibujos sin querer. */
const SOSTENER = 1000;
/** Milisegundos que tarda la pintura en irse. */
const ESCURRIR = 1100;
/** Altos de imagen por segundo al cuadrado: cae cada vez más deprisa. */
const PESO = 5;

/** Decide cuándo se borra el lienzo y a qué velocidad cae la pintura. */
export class Borrador {
  /** Dónde están los puños mientras se mantiene el gesto, en altos de imagen. */
  punos: readonly Lugar[] = [];
  /** De 0 a 1. */
  avance = 0;
  private escurriendo = 0;
  /** Tras borrar hay que abrir una mano: si no, volvería a empezar solo. */
  private armado = true;

  get borrando(): boolean {
    return this.escurriendo > 0;
  }

  /** Altos de imagen por segundo; 0 si no se está borrando. */
  get caida(): number {
    return this.borrando ? ((ESCURRIR - this.escurriendo) / 1000) * PESO : 0;
  }

  actualizar(punos: readonly Lugar[], dt: number): void {
    this.escurriendo = Math.max(0, this.escurriendo - dt);
    const dos = punos.length === 2;
    if (!dos && this.avance === 0) this.armado = true;
    // Baja poco a poco: si la cámara pierde un puño un instante, no hay que empezar de nuevo.
    this.avance = dos && this.armado
      ? Math.min(1, this.avance + dt / SOSTENER)
      : Math.max(0, this.avance - (2 * dt) / SOSTENER);
    if (dos) this.punos = punos;
    if (this.avance < 1) return;
    this.avance = 0;
    this.armado = false;
    this.escurriendo = ESCURRIR;
  }
}
