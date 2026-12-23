import type { Altavoz, Voz } from '../../base/altavoz';
import type { Trazo } from './pinceles';

/** Altos de imagen por segundo a los que el murmullo suena a tope. */
const RAPIDO = 1.4;
/** Milisegundos: el sonido sigue al gesto, pero arrastra un poco, como la pintura. */
const INERCIA = 90;
/** Burbujas por segundo con la mano a toda velocidad. */
const BURBUJAS = 9;

/** `lado`, de -1 a 1: suena por donde se está moviendo la pintura. */
export class Sonido {
  private murmullo: Voz | undefined;
  private energia = 0;
  private lado = 0;
  private tiempo = 0;
  private pendiente = 0;

  constructor(
    private readonly altavoz: Altavoz,
    private readonly azar: () => number = Math.random,
  ) {}

  /** Una vez por imagen, con los trazos de cada paso. Si no hay trazos, se va apagando. */
  mover(pasos: readonly Trazo[][], enLado: (x: number) => number, ms: number): void {
    this.pendiente += ms;
    // En pantallas de más de 60 Hz hay imágenes sin ningún paso: no es que la mano se haya parado.
    if (pasos.length === 0) return;
    const trazos = pasos.flat();
    const dt = this.pendiente;
    this.pendiente = 0;
    this.tiempo += dt / 1000;
    const rapideces = trazos.map(({ vx, vy }) => Math.hypot(vx, vy));
    const rapidez = Math.max(0, ...rapideces);
    const suma = rapideces.reduce((total, v) => total + v, 0);
    // Los trazos rápidos mandan: suena por donde está la mano que se mueve.
    const centro = trazos.reduce((total, { x }, i) => total + (x * rapideces[i]!) / suma, 0);
    const avance = 1 - Math.exp(-dt / INERCIA);
    this.energia += (Math.min(1, rapidez / RAPIDO) - this.energia) * avance;
    if (rapidez > 0) this.lado += (enLado(centro) - this.lado) * avance;
    const { energia, lado, tiempo } = this;
    if (energia < 0.01) {
      this.murmullo?.parar();
      this.murmullo = undefined;
      return;
    }
    // Grave y con el filtro ondulando: suena a algo espeso y no a viento.
    const onda = Math.sin(tiempo * 17) + Math.sin(tiempo * 29 + 2);
    this.murmullo ??= this.altavoz.voz('ruido');
    this.murmullo.ajustar({
      volumen: energia * (0.9 + 0.2 * onda),
      frecuencia: 130 + energia * (330 + 70 * onda),
      lado,
    });
    if (this.azar() < (energia * BURBUJAS * dt) / 1000) this.burbuja(energia * 0.5, lado);
  }

  /** La pintura escurre: un chorro que se va apagando, con goterones. */
  borrar(): void {
    this.altavoz.soplo({
      filtro: 'lowpass', desde: 1100, hasta: 140, glisa: 1.1, dura: 1.3, volumen: 2.2, lado: 0,
    });
    for (let i = 0; i < 9; i++) this.burbuja(0.6, this.azar() * 2 - 1, 0.1 + i * 0.11);
  }

  guardar(): void {
    [660, 990].forEach((nota, i) =>
      this.altavoz.tono({
        desde: nota, hasta: nota, glisa: 0.01, dura: 0.22, volumen: 0.6, lado: 0, espera: i * 0.09,
      }),
    );
  }

  /** Un «glup»: el tono sube al cerrarse la burbuja. */
  private burbuja(volumen: number, lado: number, espera = 0): void {
    const nota = 130 + 170 * this.azar();
    this.altavoz.tono({
      desde: nota, hasta: nota * 2.2, glisa: 0.07, dura: 0.1, volumen, lado, espera, forma: 'sine',
    });
  }
}
