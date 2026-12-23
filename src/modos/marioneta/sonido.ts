import type { Altavoz } from '../../base/altavoz';
import type { Parte } from './cuerpo';
import type { Dedo } from './hilos';
import type { MarionetaVisible } from './marionetas';

/** Notes of the same five-note scale: they sound good together, whichever fingers move. */
const NOTAS: Record<Dedo, number> = {
  pulgar: 523, anular: 659, indice: 784, menique: 880, corazon: 1047,
};
/** The bigger the bone, the lower the pitch. */
const HUESOS: Record<Parte, number> = {
  cabeza: 196, hombroA: 262, hombroB: 262, caderaA: 220, caderaB: 220,
  codoA: 523, codoB: 587, manoA: 880, manoB: 784,
  rodillaA: 392, rodillaB: 440, pieA: 659, pieB: 587,
};
/** Clicks per second when shaken as hard as possible. */
const TRAQUETEO = 16;

/** The skeleton is a xylophone: each finger plays a note and each bone sounds on impact. */
export class Sonido {
  constructor(private readonly altavoz: Altavoz) {}

  /** `lado`, from -1 to 1: it sounds where the puppet is. `dt`, in milliseconds. */
  tocar(m: MarionetaVisible, lado: number, dt: number): void {
    // The second puppet is an octave lower: with two hands they can be told apart.
    const octava = m.traje === 0 ? 1 : 0.5;
    for (const dedo of m.notas) this.madera(NOTAS[dedo] * octava, 0.9, 0.34, lado);
    for (const { parte, fuerza } of m.golpes) {
      this.madera(HUESOS[parte], 0.25 + fuerza * 0.75, 0.16, lado);
    }
    if (m.recogida) {
      [392, 523, 659, 784].forEach((nota, i) => {
        this.madera(nota * octava, 0.5, 0.22, lado, i * 0.09);
      });
    }
    if (Math.random() < (m.agitacion * TRAQUETEO * dt) / 1000) {
      this.madera(1100 + Math.random() * 900, 0.12 + m.agitacion * 0.2, 0.05, lado);
    }
  }

  /** All the notes at once, and longer: it clearly sounds like something else. */
  palmada(lado: number): void {
    for (const nota of [523, 659, 784, 1047]) this.madera(nota, 0.55, 0.8, lado);
    this.altavoz.soplo({
      filtro: 'highpass', desde: 1500, hasta: 1500, glisa: 0.01, dura: 0.06, volumen: 0.8, lado,
    });
  }

  /** The note and a high overtone that fades at once: that is what makes it sound like a bar. */
  private madera(nota: number, volumen: number, dura: number, lado: number, espera = 0): void {
    const comun = { glisa: 0.01, forma: 'sine', lado, espera } as const;
    this.altavoz.tono({ ...comun, desde: nota, hasta: nota, dura, volumen });
    this.altavoz.tono({
      ...comun, desde: nota * 3, hasta: nota * 3, dura: dura * 0.3, volumen: volumen * 0.4,
    });
  }
}
