import type { Mano } from '../../base/manos';
import type { Zona } from '../../base/puntero';
import { GRAVEDAD, lanzar, Rastro, type Vector } from './lanzamiento';

export const RADIO = 0.06;
/** Margen para coger la pelota, en palmas, además de su radio. */
const IMAN = 0.5;
/** Milisegundos que un pellizco sigue valiendo: se puede cerrar un poco antes de que llegue. */
const ANTICIPO = 130;
/**
 * La cámara y el detector van con retraso: cuando se ve el pellizco, la pelota ya no está donde
 * estaba al hacerlo. También vale cogerla donde estuvo hace un momento.
 */
const RETRASO_CAMARA = 80;
/** Milisegundos que tarda la pelota cogida en alcanzar los dedos. */
const RETRASO = 25;
/** Un vuelo más corto que esto no cuenta: si no, bastaría con soltarla y volver a cogerla. */
const VUELO_MINIMO = 350;
const PAUSA_TRAS_CAER = 1100;
const REBOTE = 0.7;

export interface Pelota extends Vector {
  vx: number;
  vy: number;
  /** Giros en radianes: en el plano de la imagen y hacia el fondo. */
  giro: number;
  vuelta: number;
  estado: 'espera' | 'cogida' | 'aire';
}

interface Interna extends Pelota {
  mano?: number;
  /** Movimiento de la mano que la lleva: hace falta aunque la mano ya no se vea. */
  ultima?: Rastro;
  vuelo: number;
  pasado: (Vector & { t: number })[];
}

interface Pellizco extends Vector {
  tamano: number;
  /** Milisegundos desde que se cerró; Infinity si ya no sirve para coger. */
  edad: number;
  puntos?: Mano['puntos'];
  rastro: Rastro;
}

export type Fase = 'espera' | 'jugando' | 'caida';

/** Las reglas y la física. No sabe nada de la pantalla: por eso se puede probar sin ella. */
export class Juego {
  fase: Fase = 'espera';
  /** Capturas de la ronda; se conservan hasta empezar la siguiente. */
  capturas = 0;
  /** Si la ronda actual ya ha superado a todas las anteriores. */
  superado = false;
  private lista: Interna[] = [];
  private manos = new Map<number, Pellizco>();
  private tiempo = 0;
  private pausa = 0;

  constructor(public record = 0) {}

  get pelotas(): readonly Pelota[] {
    return this.lista;
  }

  actualizar(manos: readonly Mano[], zona: Zona, aspecto: number, dt: number): void {
    this.tiempo += dt;
    this.seguir(manos, aspecto, dt);
    if (this.fase === 'caida') {
      this.pausa -= dt;
      if (this.pausa > 0) return;
      this.fase = 'espera';
      this.lista = [];
    }
    if (this.lista.length === 0) this.lista.push(this.nueva(zona, aspecto));

    for (const pelota of this.lista) {
      if (pelota.estado === 'cogida') this.llevar(pelota, manos, zona, dt);
      else if (pelota.estado === 'aire') this.volar(pelota, zona, aspecto, dt);
      if (pelota.estado !== 'cogida') this.intentarCoger(pelota);
      if (pelota.y > zona.abajo + RADIO) return this.perder();
    }
  }

  private seguir(manos: readonly Mano[], aspecto: number, dt: number): void {
    for (const id of this.manos.keys()) {
      if (!manos.some((m) => m.id === id)) this.manos.delete(id);
    }
    for (const mano of manos) {
      const punto = (i: number) => ({ x: mano.puntos[i]!.x * aspecto, y: mano.puntos[i]!.y });
      const [muneca, pulgar, indice, medio] = [punto(0), punto(4), punto(8), punto(9)];
      const x = (pulgar.x + indice.x) / 2;
      const y = (pulgar.y + indice.y) / 2;
      const antes = this.manos.get(mano.id);
      const m = antes ?? { x, y, tamano: 0, edad: Infinity, rastro: new Rastro() };
      m.tamano = Math.hypot(muneca.x - medio.x, muneca.y - medio.y);
      m.x = x;
      m.y = y;
      m.edad = mano.acabaDePellizcar ? 0 : mano.pellizco ? m.edad + dt : Infinity;
      // La pantalla va más rápida que la cámara: repetir una posición parecería una mano quieta.
      if (m.puntos !== mano.puntos) {
        m.puntos = mano.puntos;
        m.rastro.anotar(x, y, this.tiempo);
      }
      this.manos.set(mano.id, m);
    }
  }

  private nueva(zona: Zona, aspecto: number): Interna {
    return {
      x: ((zona.izquierda + zona.derecha) / 2) * aspecto,
      y: zona.arriba + (zona.abajo - zona.arriba) * 0.45,
      vx: 0,
      vy: 0,
      giro: 0.4,
      vuelta: 0,
      estado: 'espera',
      vuelo: 0,
      pasado: [],
    };
  }

  private llevar(p: Interna, manos: readonly Mano[], zona: Zona, dt: number): void {
    const mano = manos.find((m) => m.id === p.mano);
    const m = this.manos.get(p.mano!);
    if (mano?.pellizco && m) {
      const avance = 1 - Math.exp(-dt / RETRASO);
      p.x += (m.x - p.x) * avance;
      p.y += (m.y - p.y) * avance;
      p.ultima = m.rastro;
      return;
    }
    // Soltar y desaparecer cuentan igual: una mano muy rápida sale borrosa y el detector la pierde.
    const v = lanzar(p.ultima?.velocidad() ?? { x: 0, y: 0 }, p.y - zona.arriba - RADIO);
    p.vx = v.x;
    p.vy = v.y;
    p.estado = 'aire';
    p.mano = undefined;
    p.vuelo = 0;
    p.pasado = [];
  }

  private volar(p: Interna, zona: Zona, aspecto: number, dt: number): void {
    const s = dt / 1000;
    // Con la velocidad media del paso, la parábola es la misma a 30 que a 144 imágenes por segundo.
    p.x += p.vx * s;
    p.y += p.vy * s + (GRAVEDAD * s * s) / 2;
    p.vy += GRAVEDAD * s;
    p.giro += p.vx * 3 * s;
    p.vuelta += 4 * s;
    p.vuelo += dt;
    p.pasado.push({ x: p.x, y: p.y, t: this.tiempo });
    p.pasado = p.pasado.filter((q) => this.tiempo - q.t <= RETRASO_CAMARA);

    // Rebota en los lados: perderla por un lanzamiento torcido sería frustrante.
    const izquierda = zona.izquierda * aspecto + RADIO;
    const derecha = zona.derecha * aspecto - RADIO;
    if ((p.x < izquierda && p.vx < 0) || (p.x > derecha && p.vx > 0)) p.vx *= -REBOTE;
    p.x = Math.max(izquierda, Math.min(derecha, p.x));
  }

  private intentarCoger(p: Interna): void {
    for (const [id, m] of this.manos) {
      if (m.edad > ANTICIPO || this.lista.some((otra) => otra.mano === id)) continue;
      const alcance = RADIO + m.tamano * IMAN;
      if (![p, ...p.pasado].some((q) => Math.hypot(q.x - m.x, q.y - m.y) < alcance)) continue;
      if (p.estado === 'espera') {
        this.fase = 'jugando';
        this.capturas = 0;
        this.superado = false;
      } else if (p.vuelo >= VUELO_MINIMO) {
        this.capturas++;
        if (this.capturas > this.record) {
          this.record = this.capturas;
          this.superado = true;
        }
      }
      m.edad = Infinity;
      p.estado = 'cogida';
      p.mano = id;
      p.vx = 0;
      p.vy = 0;
      return;
    }
  }

  private perder(): void {
    this.fase = 'caida';
    this.pausa = PAUSA_TRAS_CAER;
    this.lista = [];
  }
}
