import type { Lugar } from './pinceles';

/** Milliseconds with both fists closed. Any less would erase drawings by accident. */
const SOSTENER = 1000;
/** Milliseconds the paint takes to leave. */
const ESCURRIR = 1100;
/** Image heights per second squared: it falls faster and faster. */
const PESO = 5;

/** Decides when the canvas is erased and how fast the paint falls. */
export class Borrador {
  /** Where the fists are while the gesture is held, in image heights. */
  punos: readonly Lugar[] = [];
  /** From 0 to 1. */
  avance = 0;
  private escurriendo = 0;
  /** After erasing, a hand must open: otherwise it would start again on its own. */
  private armado = true;

  get borrando(): boolean {
    return this.escurriendo > 0;
  }

  /** Image heights per second; 0 if nothing is being erased. */
  get caida(): number {
    return this.borrando ? ((ESCURRIR - this.escurriendo) / 1000) * PESO : 0;
  }

  actualizar(punos: readonly Lugar[], dt: number): void {
    this.escurriendo = Math.max(0, this.escurriendo - dt);
    const dos = punos.length === 2;
    if (!dos && this.avance === 0) this.armado = true;
    // It drops gradually: if the camera briefly loses a fist, there is no need to start over.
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
