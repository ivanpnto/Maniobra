/** Milisegundos con el gesto quieto antes de que se vea nada: una mano de paso no hace nada. */
const ESPERA = 400;
/** Lo que tarda después en cargarse, ya a la vista. */
const CARGA = 600;
const TOTAL = ESPERA + CARGA;
/** Un fallo de detección más corto que esto no lo apaga. */
const GRACIA = 200;
/** El escudo se despliega por partes: necesita tiempo para que se vean. */
const APARECER = 850;
const DESAPARECER = 320;

/**
 * Un hechizo que se mantiene mientras dure su gesto. Pide quietud para empezar, así saludar
 * no lo activa, pero una vez invocado acompaña a la mano.
 */
export class Invocacion {
  private cargado = 0;
  private sinGesto = Infinity;
  private invocado = false;
  private visible = 0;

  /** De 0 a 1 mientras se carga; vuelve a 0 al invocarse. */
  get carga(): number {
    return this.invocado ? 0 : Math.max(0, this.cargado - ESPERA) / CARGA;
  }

  /** De 0 a 1: cuánto se ve el hechizo. */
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
      // Al fallar se vacía deprisa en vez de a cero de golpe: un temblor no obliga a repetir.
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
