import type { Mano } from '../../base/manos';
import type { Zona } from '../../base/puntero';
import { GRAVEDAD, lanzar, Rastro, type Vector } from './lanzamiento';

export const RADIO = 0.06;
/** Margin for catching the ball, in palms, on top of its radius. */
const IMAN = 0.5;
/** Milliseconds a pinch stays valid: you can close it slightly before the ball arrives. */
const ANTICIPO = 130;
/**
 * Camera and detector lag behind: by the time the pinch is seen, the ball is no longer where
 * it was when it was made. Catching it where it was a moment ago also counts.
 */
const RETRASO_CAMARA = 80;
/** Milliseconds the caught ball takes to reach the fingers. */
const RETRASO = 25;
/**
 * Milliseconds with the fingers open before releasing it, if the hand is not going up. When
 * moved fast it looks blurry and the pinch flickers: without this, the ball slipped away while
 * gaining momentum.
 */
const CONFIRMAR = 45;
/** And without seeing the hand. */
const CONFIRMAR_PERDIDA = 200;
/** A shorter flight does not count: otherwise releasing and catching it again would be enough. */
const VUELO_MINIMO = 350;
const PAUSA_TRAS_CAER = 1100;
/** With a record it lasts longer: there is time to celebrate it. */
const PAUSA_CON_RECORD = 2200;
/** Catches in a row for another ball to come in. */
export const POR_PELOTA = 10;
export const MAXIMO = 3;
/** How long a new ball floats before falling: with no limit, never catching it would be enough. */
const PLAZO = 4000;
const REBOTE = 0.7;

export interface Pelota extends Vector {
  vx: number;
  vy: number;
  estado: 'espera' | 'cogida' | 'aire';
  /** From 0 to 1: how little floating time the waiting one has left. */
  prisa: number;
  /** From 1 to 0 after catching it: how much of the hit is still visible. */
  golpe: number;
}

interface Interna extends Pelota {
  /** Milliseconds it will keep floating. The first one waits as long as needed. */
  plazo: number;
  mano?: number;
  /** Movement of the hand carrying it: needed even when the hand is no longer seen. */
  ultima: Rastro;
  /** Milliseconds the hand has been open or unseen. */
  abierta: number;
  vuelo: number;
  caida: boolean;
  pasado: (Vector & { t: number })[];
}

interface Pellizco extends Vector {
  tamano: number;
  /** Milliseconds since it closed; Infinity if it can no longer catch. */
  edad: number;
  puntos?: Mano['puntos'];
  rastro: Rastro;
}

/** What has just happened, so that drawing and sound react without knowing the rules. */
export type Suceso =
  | (Vector & { tipo: 'coger'; pelota: number; cuenta: boolean })
  | (Vector & { tipo: 'lanzar' | 'entrar'; pelota: number })
  | (Vector & { tipo: 'caer'; pelota: number; primera: boolean })
  | { tipo: 'record' }
  | { tipo: 'fin' };

/** Milliseconds the ball takes to recover its shape. */
const GOLPE = 260;

export type Fase = 'espera' | 'jugando' | 'caida';

/** The rules and the physics. It knows nothing about the screen, so it can be tested without it. */
export class Juego {
  fase: Fase = 'espera';
  /** Catches in the round; kept until the next one starts. */
  capturas = 0;
  /** Whether this round has beaten a previous record. The very first one beats nothing. */
  superado = false;
  /** Those of the last update. */
  sucesos: Suceso[] = [];
  private lista: Interna[] = [];
  private manos = new Map<number, Pellizco>();
  private tiempo = 0;
  private pausa = 0;
  /** The record at the start of the round. */
  private anterior = 0;

  constructor(public record = 0) {}

  get pelotas(): readonly Pelota[] {
    return this.lista;
  }

  actualizar(manos: readonly Mano[], zona: Zona, aspecto: number, dt: number): void {
    this.tiempo += dt;
    this.sucesos = [];
    for (const p of this.lista) p.golpe = Math.max(0, p.golpe - dt / GOLPE);
    this.seguir(manos, aspecto, dt);
    if (this.fase === 'caida') {
      this.pausa -= dt;
      for (const p of this.lista) this.volar(p, zona, aspecto, dt);
      this.caidas(zona);
      if (this.pausa > 0) return;
      this.fase = 'espera';
      this.lista = [];
    }
    if (this.lista.length === 0) this.lista.push(nueva(zona, aspecto, 0.45, Infinity));

    for (const p of this.lista) {
      if (p.estado === 'cogida') this.llevar(p, manos, zona, dt);
      else if (p.estado === 'aire') this.volar(p, zona, aspecto, dt);
      else this.flotar(p, dt);
    }
    for (const id of this.manos.keys()) this.intentarCoger(id);
    if (this.caidas(zona)) return this.perder();

    const tocan = Math.min(MAXIMO, 1 + Math.floor(this.capturas / POR_PELOTA));
    if (this.fase === 'jugando' && this.lista.length < tocan) {
      const p = nueva(zona, aspecto, 0.3, PLAZO);
      this.lista.push(p);
      this.sucesos.push({ tipo: 'entrar', pelota: this.lista.length - 1, x: p.x, y: p.y });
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
      // The screen is faster than the camera: a repeated position would look like a still hand.
      if (m.puntos !== mano.puntos) {
        m.puntos = mano.puntos;
        m.rastro.anotar(x, y, this.tiempo);
      }
      this.manos.set(mano.id, m);
    }
  }

  private flotar(p: Interna, dt: number): void {
    p.plazo -= dt;
    p.prisa = Math.max(0, Math.min(1, 1 - p.plazo / PLAZO));
    if (p.plazo <= 0) this.soltar(p);
  }

  private soltar(p: Interna): void {
    p.estado = 'aire';
    p.mano = undefined;
    p.vuelo = 0;
    p.prisa = 0;
    p.pasado = [];
  }

  private llevar(p: Interna, manos: readonly Mano[], zona: Zona, dt: number): void {
    const mano = manos.find((m) => m.id === p.mano);
    const m = this.manos.get(p.mano!);
    p.abierta = mano?.pellizco ? 0 : p.abierta + dt;
    const espera = p.ultima.subiendo ? 0 : mano ? CONFIRMAR : CONFIRMAR_PERDIDA;
    if (p.abierta === 0 || p.abierta < espera) {
      if (!m) return;
      const avance = 1 - Math.exp(-dt / RETRASO);
      p.x += (m.x - p.x) * avance;
      p.y += (m.y - p.y) * avance;
      return;
    }
    // Releasing and vanishing count the same: a very fast hand is blurry and gets lost.
    const v = lanzar(p.ultima.velocidad(), p.y - zona.arriba - RADIO);
    p.vx = v.x;
    p.vy = v.y;
    this.soltar(p);
    this.sucesos.push({ tipo: 'lanzar', pelota: this.lista.indexOf(p), x: p.x, y: p.y });
  }

  private volar(p: Interna, zona: Zona, aspecto: number, dt: number): void {
    const s = dt / 1000;
    // With the mean speed of the step, the arc is the same at 30 as at 144 frames per second.
    p.x += p.vx * s;
    p.y += p.vy * s + (GRAVEDAD * s * s) / 2;
    p.vy += GRAVEDAD * s;
    p.vuelo += dt;
    p.pasado.push({ x: p.x, y: p.y, t: this.tiempo });
    p.pasado = p.pasado.filter((q) => this.tiempo - q.t <= RETRASO_CAMARA);

    // It bounces off the sides: losing it to a crooked throw would be frustrating.
    const izquierda = zona.izquierda * aspecto + RADIO;
    const derecha = zona.derecha * aspecto - RADIO;
    if ((p.x < izquierda && p.vx < 0) || (p.x > derecha && p.vx > 0)) p.vx *= -REBOTE;
    p.x = Math.max(izquierda, Math.min(derecha, p.x));
  }

  private intentarCoger(id: number): void {
    const m = this.manos.get(id)!;
    if (m.edad > ANTICIPO || this.lista.some((p) => p.mano === id)) return;
    // With several within reach, the closest one: that is what the player was aiming at.
    let elegida: Interna | undefined;
    let menor = RADIO + m.tamano * IMAN;
    for (const p of this.lista) {
      if (p.estado === 'cogida') continue;
      const distancia = Math.min(
        ...[p, ...p.pasado].map((q) => Math.hypot(q.x - m.x, q.y - m.y)),
      );
      if (distancia >= menor) continue;
      menor = distancia;
      elegida = p;
    }
    if (!elegida) return;
    let cuenta = false;

    if (this.fase === 'espera') {
      this.fase = 'jugando';
      this.capturas = 0;
      this.superado = false;
      this.anterior = this.record;
    } else if (elegida.estado === 'aire' && elegida.vuelo >= VUELO_MINIMO) {
      cuenta = true;
      this.capturas++;
      this.record = Math.max(this.record, this.capturas);
      if (!this.superado && this.anterior > 0 && this.capturas > this.anterior) {
        this.superado = true;
        this.sucesos.push({ tipo: 'record' });
      }
    }
    m.edad = Infinity;
    Object.assign(elegida, { estado: 'cogida', mano: id, vx: 0, vy: 0, prisa: 0, golpe: 1, abierta: 0, ultima: m.rastro });
    const pelota = this.lista.indexOf(elegida);
    this.sucesos.push({ tipo: 'coger', pelota, cuenta, x: m.x, y: m.y });
  }

  /** Records those that have just touched the ground. True if there are any. */
  private caidas(zona: Zona): boolean {
    const nuevas = this.lista.filter((p) => !p.caida && p.y > zona.abajo + RADIO);
    for (const p of nuevas) {
      p.caida = true;
      const primera = this.fase === 'jugando' && p === nuevas[0];
      const pelota = this.lista.indexOf(p);
      this.sucesos.push({ tipo: 'caer', pelota, primera, x: p.x, y: zona.abajo });
    }
    return nuevas.length > 0;
  }

  /** The round ends: the other balls fall too, and can no longer be caught. */
  private perder(): void {
    this.fase = 'caida';
    this.pausa = this.superado ? PAUSA_CON_RECORD : PAUSA_TRAS_CAER;
    this.sucesos.push({ tipo: 'fin' });
    for (const p of this.lista) if (p.estado !== 'aire') this.soltar(p);
  }
}

/** `altura`, from 0 at the top to 1 at the bottom. */
function nueva(zona: Zona, aspecto: number, altura: number, plazo: number): Interna {
  return {
    x: ((zona.izquierda + zona.derecha) / 2) * aspecto,
    y: zona.arriba + (zona.abajo - zona.arriba) * altura,
    vx: 0,
    vy: 0,
    estado: 'espera',
    prisa: 0,
    golpe: 0,
    plazo,
    vuelo: 0,
    abierta: 0,
    ultima: new Rastro(),
    caida: false,
    pasado: [],
  };
}
