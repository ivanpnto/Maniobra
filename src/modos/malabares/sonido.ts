import type { Altavoz } from '../../base/altavoz';

/** Do, re, mi, sol, la: cualquier combinación suena bien, se coja como se coja. */
const ESCALA = [0, 2, 4, 7, 9];

/** `lado`, de -1 a 1: suena por donde está la pelota y se sabe qué mano ha sido sin mirarla. */
export class Sonido {
  constructor(private readonly altavoz: Altavoz) {}

  /** Un «pop» que sube por la escala con la racha. */
  coger(racha: number, lado: number): void {
    const paso = racha % (ESCALA.length * 2);
    const semitonos = ESCALA[paso % ESCALA.length]! + 12 * Math.floor(paso / ESCALA.length);
    const nota = 330 * 2 ** (semitonos / 12);
    this.altavoz.tono({ desde: nota * 0.6, hasta: nota, glisa: 0.04, dura: 0.2, volumen: 1.6, lado });
  }

  /** Un soplido suave: se oye en cada lanzamiento y no debe cansar. */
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
