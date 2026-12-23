import type { Altavoz } from '../../base/altavoz';

/** C, D, E, G, A: any combination sounds good, however they are caught. */
const ESCALA = [0, 2, 4, 7, 9];

/** `lado`, from -1 to 1: it sounds where the ball is, which tells you the hand without looking. */
export class Sonido {
  constructor(private readonly altavoz: Altavoz) {}

  /** A "pop" that climbs the scale with the streak. */
  coger(racha: number, lado: number): void {
    const paso = racha % (ESCALA.length * 2);
    const semitonos = ESCALA[paso % ESCALA.length]! + 12 * Math.floor(paso / ESCALA.length);
    const nota = 330 * 2 ** (semitonos / 12);
    this.altavoz.tono({ desde: nota * 0.6, hasta: nota, glisa: 0.04, dura: 0.2, volumen: 1.6, lado });
  }

  /** A soft puff: it is heard on every throw and must not get tiring. */
  lanzar(lado: number): void {
    this.altavoz.soplo({
      filtro: 'bandpass', cierre: 3, desde: 500, hasta: 2200, glisa: 0.2, dura: 0.26, volumen: 2.4, lado,
    });
  }

  caer(lado: number): void {
    this.altavoz.tono({ desde: 190, hasta: 48, glisa: 0.2, dura: 0.36, volumen: 2, lado });
    this.altavoz.soplo({
      filtro: 'lowpass', desde: 900, hasta: 900, glisa: 0.1, dura: 0.14, volumen: 1.4, lado,
    });
  }

  entrar(): void {
    this.melodia([523, 784], 0.1);
  }

  record(): void {
    this.melodia([523, 659, 784, 1047], 0.09);
  }

  private melodia(notas: number[], separacion: number): void {
    notas.forEach((nota, i) => {
      this.altavoz.tono({
        desde: nota, hasta: nota, glisa: 0.01, dura: 0.24, volumen: 0.6, lado: 0,
        espera: i * separacion,
      });
    });
  }
}
