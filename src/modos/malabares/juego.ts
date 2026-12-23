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
/**
 * Milisegundos con los dedos abiertos antes de soltarla, si la mano no está subiendo. Al mover la mano deprisa sale borrosa y el
 * pellizco parpadea: sin esto, la pelota se escapaba al coger impulso.
 */
const CONFIRMAR = 45;
/** Y sin ver la mano. */
const CONFIRMAR_PERDIDA = 200;
/** Un vuelo más corto que esto no cuenta: si no, bastaría con soltarla y volver a cogerla. */
const VUELO_MINIMO = 350;
const PAUSA_TRAS_CAER = 1100;
/** Con récord dura más: da tiempo a celebrarlo. */
const PAUSA_CON_RECORD = 2200;
/** Capturas seguidas para que entre otra pelota. */
export const POR_PELOTA = 10;
export const MAXIMO = 3;
/** Lo que flota una pelota nueva antes de caer: sin plazo, bastaría con no cogerla nunca. */
const PLAZO = 4000;
const REBOTE = 0.7;

export interface Pelota extends Vector {
  vx: number;
  vy: number;
  estado: 'espera' | 'cogida' | 'aire';
  /** De 0 a 1: lo poco que le queda flotando a la que espera. */
  prisa: number;
  /** De 1 a 0 tras cogerla: cuánto se nota todavía el golpe. */
  golpe: number;
}

interface Interna extends Pelota {
  /** Milisegundos que seguirá flotando. La primera espera lo que haga falta. */
  plazo: number;
  mano?: number;
  /** Movimiento de la mano que la lleva: hace falta aunque la mano ya no se vea. */
  ultima: Rastro;
  /** Milisegundos que la mano lleva abierta o sin verse. */
  abierta: number;
  vuelo: number;
  caida: boolean;
  pasado: (Vector & { t: number })[];
}

interface Pellizco extends Vector {
  tamano: number;
  /** Milisegundos desde que se cerró; Infinity si ya no sirve para coger. */
  edad: number;
  puntos?: Mano['puntos'];
  rastro: Rastro;
}

/** Lo que acaba de pasar, para que quien dibuja y suena reaccione sin conocer las reglas. */
export type Suceso =
  | (Vector & { tipo: 'coger'; pelota: number; cuenta: boolean })
  | (Vector & { tipo: 'lanzar' | 'entrar'; pelota: number })
  | (Vector & { tipo: 'caer'; pelota: number; primera: boolean })
  | { tipo: 'record' }
  | { tipo: 'fin' };

/** Milisegundos que tarda la pelota en recuperar la forma. */
const GOLPE = 260;

export type Fase = 'espera' | 'jugando' | 'caida';

/** Las reglas y la física. No sabe nada de la pantalla: por eso se puede probar sin ella. */
export class Juego {
  fase: Fase = 'espera';
  /** Capturas de la ronda; se conservan hasta empezar la siguiente. */
  capturas = 0;
  /** Si esta ronda ha batido un récord anterior. La primera de todas no bate nada. */
  superado = false;
  /** Los de la última actualización. */
  sucesos: Suceso[] = [];
  private lista: Interna[] = [];
  private manos = new Map<number, Pellizco>();
  private tiempo = 0;
  private pausa = 0;
  /** El récord que había al empezar la ronda. */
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
      // La pantalla va más rápida que la cámara: repetir una posición parecería una mano quieta.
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
    // Soltar y desaparecer cuentan igual: una mano muy rápida sale borrosa y el detector la pierde.
    const v = lanzar(p.ultima.velocidad(), p.y - zona.arriba - RADIO);
    p.vx = v.x;
    p.vy = v.y;
    this.soltar(p);
    this.sucesos.push({ tipo: 'lanzar', pelota: this.lista.indexOf(p), x: p.x, y: p.y });
  }

  private volar(p: Interna, zona: Zona, aspecto: number, dt: number): void {
    const s = dt / 1000;
    // Con la velocidad media del paso, la parábola es la misma a 30 que a 144 imágenes por segundo.
    p.x += p.vx * s;
    p.y += p.vy * s + (GRAVEDAD * s * s) / 2;
    p.vy += GRAVEDAD * s;
    p.vuelo += dt;
    p.pasado.push({ x: p.x, y: p.y, t: this.tiempo });
    p.pasado = p.pasado.filter((q) => this.tiempo - q.t <= RETRASO_CAMARA);

    // Rebota en los lados: perderla por un lanzamiento torcido sería frustrante.
    const izquierda = zona.izquierda * aspecto + RADIO;
    const derecha = zona.derecha * aspecto - RADIO;
    if ((p.x < izquierda && p.vx < 0) || (p.x > derecha && p.vx > 0)) p.vx *= -REBOTE;
    p.x = Math.max(izquierda, Math.min(derecha, p.x));
  }

  private intentarCoger(id: number): void {
    const m = this.manos.get(id)!;
    if (m.edad > ANTICIPO || this.lista.some((p) => p.mano === id)) return;
    // Con varias al alcance, la más cercana: es a la que apuntaba el jugador.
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

  /** Apunta las que acaban de tocar el suelo. Cierto si hay alguna. */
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

  /** Se acaba la ronda: las demás pelotas caen también, y ya no se pueden coger. */
  private perder(): void {
    this.fase = 'caida';
    this.pausa = this.superado ? PAUSA_CON_RECORD : PAUSA_TRAS_CAER;
    this.sucesos.push({ tipo: 'fin' });
    for (const p of this.lista) if (p.estado !== 'aire') this.soltar(p);
  }
}

/** `altura`, de 0 arriba a 1 abajo. */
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
