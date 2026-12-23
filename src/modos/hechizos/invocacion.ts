/** Milliseconds holding the gesture before anything shows: a passing hand does nothing. */
const ESPERA = 400;
/** How long it then takes to charge, already visible. */
const CARGA = 600;
const TOTAL = ESPERA + CARGA;
/** A detection failure shorter than this does not turn it off. */
const GRACIA = 200;
/** The shield unfolds in parts: they need time to be seen. */
const APARECER = 850;
const DESAPARECER = 320;

/**
 * A spell that lasts as long as its gesture. It needs stillness to start, so that waving
 * does not trigger it, but once summoned it follows the hand.
 */
export class Invocacion {
  private cargado = 0;
  private sinGesto = Infinity;
  private invocado = false;
  private visible = 0;

  /** From 0 to 1 while charging; returns to 0 when summoned. */
  get carga(): number {
    return this.invocado ? 0 : Math.max(0, this.cargado - ESPERA) / CARGA;
  }

  /** From 0 to 1: how visible the spell is. */
  get fuerza(): number {
    return this.visible;
  }

  get terminado(): boolean {
    return this.cargado === 0 && !this.invocado && this.visible === 0;
  }

  actualizar(gesto: boolean, quieta: boolean, dt: number): void {
    this.sinGesto = gesto ? 0 : this.sinGesto + dt;
    if (this.sinGesto > GRACIA) this.invocado = false;

    if (this.invocado) {
      this.cargado = 0;
    } else {
      // On failure it drains quickly, not straight to zero: a tremor does not force a restart.
      const avance = gesto && quieta ? dt : -dt * 2;
      this.cargado = Math.min(TOTAL, Math.max(0, this.cargado + avance));
      if (this.cargado === TOTAL) {
        this.invocado = true;
        this.cargado = 0;
      }
    }
    const paso = this.invocado ? dt / APARECER : -dt / DESAPARECER;
    this.visible = Math.min(1, Math.max(0, this.visible + paso));
  }
}
