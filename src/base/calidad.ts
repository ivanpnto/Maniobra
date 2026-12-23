/** 0 is full quality; 2, the lowest that still looks good. */
export type Nivel = 0 | 1 | 2;

/** Drawing size, relative to the camera. */
const ESCALAS = [1, 0.75, 0.6] as const;
/** Minimum milliseconds between detections. Movement is smoothed, so it is barely noticeable. */
const DESCANSOS = [0, 30, 45] as const;
/** Below this many frames per second it feels choppy; above the other, there is room to spare. */
const LENTO = 45;
const FLUIDO = 57;
/** Milliseconds per measurement, and those ignored after a change: downloads and compilation. */
const MEDIR = 1500;
const ASENTAR = 1000;
/** Milliseconds running smoothly before trying to go up. If that fails, the wait gets longer. */
const SUBIR = 12_000;
/** A pause this long is a hidden tab, not a slow computer. */
const PAUSA = 1000;
/** How much the lowest quality must gain to be worth it. */
const MEJORA = 1.15;

/** Watches the frame rate and lowers the quality on computers that cannot keep up. */
export class Calidad {
  private actual: Nivel;
  private asentando = ASENTAR;
  private intervalos: number[] = [];
  private tiempo = 0;
  private fluido = 0;
  private espera = SUBIR;
  private subio = false;
  /** Frames per second achieved at full quality. */
  private antes = 0;
  /** Going down did not help: the limit is elsewhere, such as a browser in power-saving mode. */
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

  /** On changing screens: each mode has a different cost, so it has to be measured again. */
  reiniciar(): void {
    this.inutil = false;
    this.antes = 0;
    this.empezar();
  }

  /** On every screen frame, with the milliseconds since the previous one. */
  imagen(dt: number): void {
    if (dt > PAUSA) return this.empezar();
    if (this.asentando > 0) {
      this.asentando -= dt;
      return;
    }
    this.tiempo += dt;
    this.intervalos.push(dt);
    if (this.tiempo < MEDIR) return;
    // Without the two worst: a single hiccup says nothing about the computer.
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
