import type { Altavoz, Voz } from '../../base/altavoz';
import type { Golpe } from './balas';
import type { Escena, ImpactoVisible } from './luz';
import type { Pistola } from './pistola';

/** Convierte la posición en la imagen en un lado, de -1 a 1, tal como se ve en el espejo. */
type Lado = (x: number) => number;

/** Pone sonido a lo que se ve: el volumen sigue a la misma `fuerza` que el dibujo. */
export class Sonido {
  private voces = new Map<string, Voz>();
  private usadas = new Set<string>();
  private encendidos = new Set<string>();

  constructor(private readonly altavoz: Altavoz) {}

  /** Lo que se mantiene. `segundos` es el reloj del modo. */
  sostener({ escudos, fuegos, rayos }: Escena, aspecto: number, segundos: number, lado: Lado): void {
    this.usadas.clear();
    const encendidos = new Set<string>();
    for (const e of escudos) {
      if (e.fuerza === 0) continue;
      const clave = `escudo${e.id}`;
      encendidos.add(clave);
      if (!this.encendidos.has(clave)) this.invocar(lado(e.x));
      // Dos notas casi iguales se baten entre sí: suena a energía y no a pitido.
      const zumbido = { volumen: e.fuerza * 0.1 * (1 + e.golpe * 2), lado: lado(e.x) };
      this.voz(`${clave}a`, 'triangle').ajustar({ ...zumbido, frecuencia: 110 });
      this.voz(`${clave}b`, 'triangle').ajustar({ ...zumbido, frecuencia: 111.5 });
    }
    for (const f of fuegos) {
      const clave = `fuego${f.semilla}`;
      if (f.fuerza > 0) {
        encendidos.add(clave);
        if (!this.encendidos.has(clave)) this.prender(lado(f.x));
        // Crepita: tres ondas que no encajan nunca se repiten a oído.
        const temblor =
          Math.sin(segundos * 23) + Math.sin(segundos * 37 + f.semilla) + Math.sin(segundos * 61);
        this.voz(clave, 'ruido').ajustar({
          volumen: f.fuerza * (0.32 + 0.05 * temblor + 0.4 * Math.abs(f.viento)),
          frecuencia: 420 + 60 * temblor + 900 * Math.abs(f.viento),
          lado: lado(f.x),
        });
      } else if (f.carga > 0) {
        // Sube con la carga: se oye cuánto falta para poder abrir la mano.
        this.voz(`${clave}c`, 'triangle').ajustar({
          volumen: f.carga ** 2 * 0.15, frecuencia: 90 + 130 * f.carga, lado: lado(f.x),
        });
      }
    }
    for (const r of rayos) {
      encendidos.add('rayo');
      const centro = lado((r.a.x + r.b.x) / 2);
      if (!this.encendidos.has('rayo')) this.saltar(centro);
      // Al separar las manos se tensa y sube de tono.
      const largo = Math.hypot((r.a.x - r.b.x) * aspecto, r.a.y - r.b.y);
      const chispa = Math.random();
      this.voz('rayo', 'sawtooth').ajustar({
        volumen: r.fuerza * (0.07 + 0.07 * chispa), frecuencia: 70 + 130 * largo + 25 * chispa, lado: centro,
      });
      this.voz('rayo-aire', 'ruido').ajustar({
        volumen: r.fuerza * 0.16 * chispa, frecuencia: 5000, lado: centro,
      });
    }
    this.encendidos = encendidos;
    for (const [clave, voz] of this.voces) {
      if (this.usadas.has(clave)) continue;
      voz.parar();
      this.voces.delete(clave);
    }
  }

  disparar({ x, doble }: Pistola, lado: Lado): void {
    this.altavoz.tono(
      doble
        ? { desde: 520, hasta: 70, glisa: 0.3, dura: 0.42, volumen: 1.3, forma: 'square', lado: lado(x) }
        : { desde: 1500, hasta: 220, glisa: 0.13, dura: 0.2, volumen: 1.2, forma: 'square', lado: lado(x) },
    );
  }

  /** Discreto: una bala rebota varias veces y puede haber doce. */
  rebotar({ x, radio }: ImpactoVisible, lado: Lado): void {
    const nota = Math.max(260, 900 - radio * 2500);
    this.altavoz.tono({ desde: nota, hasta: nota * 0.6, glisa: 0.05, dura: 0.08, volumen: 0.5, lado: lado(x) });
  }

  /** Los armónicos no encajan entre sí, como en una campana: suena a metal. */
  golpearEscudo({ fuerza }: Golpe, x: number, lado: Lado): void {
    [420, 1130, 1870].forEach((nota, i) => {
      this.altavoz.tono({
        desde: nota, hasta: nota, glisa: 0.01, dura: 0.6 - i * 0.15,
        volumen: (fuerza * 0.7) / (i + 1), forma: 'sine', lado: lado(x),
      });
    });
  }

  private invocar(lado: number): void {
    this.altavoz.tono({ desde: 110, hasta: 440, glisa: 0.3, dura: 0.5, volumen: 0.8, lado });
    this.altavoz.tono({ desde: 165, hasta: 660, glisa: 0.3, dura: 0.5, volumen: 0.4, lado });
  }

  private prender(lado: number): void {
    this.altavoz.soplo({
      filtro: 'lowpass', desde: 2600, hasta: 300, glisa: 0.4, dura: 0.55, volumen: 1.8, lado,
    });
  }

  private saltar(lado: number): void {
    this.altavoz.soplo({
      filtro: 'highpass', desde: 1200, hasta: 4000, glisa: 0.1, dura: 0.16, volumen: 1, lado,
    });
  }

  private voz(clave: string, tipo: OscillatorType | 'ruido'): Voz {
    this.usadas.add(clave);
    let voz = this.voces.get(clave);
    if (!voz) this.voces.set(clave, (voz = this.altavoz.voz(tipo)));
    return voz;
  }
}
