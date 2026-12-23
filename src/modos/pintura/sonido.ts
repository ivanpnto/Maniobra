import type { Altavoz, Voz } from '../../base/altavoz';
import type { Trazo } from './pinceles';

/** Image heights per second at which the murmur is loudest. */
const RAPIDO = 1.4;
/** Milliseconds: the sound follows the gesture but drags a little, like the paint. */
const INERCIA = 90;
/** Bubbles per second with the hand at full speed. */
const BURBUJAS = 9;

/** `lado`, from -1 to 1: it sounds where the paint is moving. */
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

  /** Once per frame, with the strokes of each step. Without strokes, it fades out. */
  mover(pasos: readonly Trazo[][], enLado: (x: number) => number, ms: number): void {
    this.pendiente += ms;
    // On screens above 60 Hz some frames have no steps: that does not mean the hand has stopped.
    if (pasos.length === 0) return;
    const trazos = pasos.flat();
    const dt = this.pendiente;
    this.pendiente = 0;
    this.tiempo += dt / 1000;
    const rapideces = trazos.map(({ vx, vy }) => Math.hypot(vx, vy));
    const rapidez = Math.max(0, ...rapideces);
    const suma = rapideces.reduce((total, v) => total + v, 0);
    // Fast strokes prevail: it sounds where the moving hand is.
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
    // Low and with a wavering filter: it sounds like something thick and not like wind.
    const onda = Math.sin(tiempo * 17) + Math.sin(tiempo * 29 + 2);
    this.murmullo ??= this.altavoz.voz('ruido');
    this.murmullo.ajustar({
      volumen: energia * (0.9 + 0.2 * onda),
      frecuencia: 130 + energia * (330 + 70 * onda),
      lado,
    });
    if (this.azar() < (energia * BURBUJAS * dt) / 1000) this.burbuja(energia * 0.5, lado);
  }

  /** The paint drips: a stream that fades out, with thick drops. */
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

  /** A "gulp": the pitch rises as the bubble closes. */
  private burbuja(volumen: number, lado: number, espera = 0): void {
    const nota = 130 + 170 * this.azar();
    this.altavoz.tono({
      desde: nota, hasta: nota * 2.2, glisa: 0.07, dura: 0.1, volumen, lado, espera, forma: 'sine',
    });
  }
}
