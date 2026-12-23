/** 0, toda la calidad; 2, la mínima que sigue viéndose bien. */
export type Nivel = 0 | 1 | 2;

/** Tamaño al que se dibuja, respecto a la cámara. */
const ESCALAS = [1, 0.75, 0.6] as const;
/** Milisegundos mínimos entre dos detecciones. El movimiento se suaviza: apenas se nota. */
const DESCANSOS = [0, 30, 45] as const;
/** Por debajo de estas imágenes por segundo se nota a tirones; por encima de las otras, sobra. */
const LENTO = 45;
const FLUIDO = 57;
/** Milisegundos de cada medición, y lo que se ignora tras un cambio: descargas y compilaciones. */
const MEDIR = 1500;
const ASENTAR = 1000;
/** Milisegundos con fluidez de sobra antes de probar a subir. Si sale mal, se espera más. */
const SUBIR = 12_000;
/** Una pausa así es una pestaña oculta, no un equipo lento. */
const PAUSA = 1000;
/** Lo que debe ganar la calidad mínima para que compense. */
const MEJORA = 1.15;

/** Vigila la fluidez y baja la calidad en los equipos que no llegan. */
export class Calidad {
  private actual: Nivel;
  private asentando = ASENTAR;
  private intervalos: number[] = [];
  private tiempo = 0;
  private fluido = 0;
  private espera = SUBIR;
  private subio = false;
  /** Imágenes por segundo que daba con toda la calidad. */
  private antes = 0;
  /** Bajar no ha servido: el límite es otro, como un navegador en modo de ahorro. */
  private inutil = false;

  constructor(inicial: Nivel = 0) {
    this.actual = inicial;
  }

  get nivel(): Nivel {
    return this.actual;
  }

  get escala(): number {
    return ESCALAS[this.nivel];
  }

  get descanso(): number {
    return DESCANSOS[this.nivel];
  }

  /** Al cambiar de pantalla: cada modo pesa distinto y hay que volver a medir. */
  reiniciar(): void {
    this.inutil = false;
    this.antes = 0;
    this.empezar();
  }

  /** Con cada imagen de pantalla y los milisegundos desde la anterior. */
  imagen(dt: number): void {
    if (dt > PAUSA) return this.empezar();
    if (this.asentando > 0) {
      this.asentando -= dt;
      return;
    }
    this.tiempo += dt;
    this.intervalos.push(dt);
    if (this.tiempo < MEDIR) return;
    // Sin los dos peores: un tirón suelto no dice nada del equipo.
    const normales = this.intervalos.sort((a, b) => a - b).slice(0, -2);
    const ritmo = (normales.length * 1000) / normales.reduce((a, b) => a + b, 0);
    this.tiempo = 0;
    this.intervalos = [];
    this.juzgar(ritmo);
  }

  private juzgar(ritmo: number): void {
    if (this.inutil) return;
    if (ritmo < LENTO) {
      this.fluido = 0;
      if (this.actual === 0) this.antes = ritmo;
      if (this.subio) this.espera *= 4;
      this.subio = false;
      if (this.actual < 2) this.cambiar((this.actual + 1) as Nivel);
      else if (this.antes > 0 && ritmo < this.antes * MEJORA) {
        this.inutil = true;
        this.cambiar(0);
      }
      return;
    }
    this.fluido = ritmo >= FLUIDO ? this.fluido + MEDIR : 0;
    if (this.actual > 0 && this.fluido >= this.espera) {
      this.subio = true;
      this.cambiar((this.actual - 1) as Nivel);
    }
  }

  private cambiar(nivel: Nivel): void {
    this.actual = nivel;
    this.empezar();
  }

  private empezar(): void {
    this.asentando = ASENTAR;
    this.tiempo = 0;
    this.intervalos = [];
    this.fluido = 0;
  }
}
