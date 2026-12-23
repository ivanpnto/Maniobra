import type { Mano } from '../../base/manos';
import { Cuerpo, REPOSO, type Golpe, type Hilo, type Parte, type Punto } from './cuerpo';
import { medirTirones, type Dedo, type Tirones } from './hilos';

/** Milliseconds a hand must be visible to bring out a puppet: just passing by does not. */
const APARECER = 250;
/** The second needs longer: it is often the other hand just peeking in, or a detector error. */
const APARECER_SEGUNDA = 700;
/** A detection failure shorter than this does not release the strings. */
const GRACIA = 700;
/** If the hand comes back within this distance, in image heights, it carries on as if nothing. */
const CERCA = 0.35;
/** Two hands closer than this, in palms, are the same one detected twice. */
const REPETIDA = 0.8;
/** Without a hand, it stays on the floor for this long before leaving. */
const ESPERA = 2500;
const FUNDIDO = 300;
/** Milliseconds it takes to follow the hand: filters the tremor without a noticeable delay. */
const RETRASO = 45;
const RETRASO_DEDOS = 45;
/** Image heights per second. Any faster is a detector jump, and would cause a whiplash. */
const VELOCIDAD = 4;
/** With all four fingers above this, the hand drops the puppet; below it, it picks it up. */
const SOLTAR = 0.85;
const RECOGER = 0.6;
/** Milliseconds with the fist closed: a detector flicker does not drop it. */
const CERRAR = 100;
/** Milliseconds the strings take to lift it off the floor. */
const RECOGIDA = 1400;
/** String let out by the hand on release, in image heights. */
const SUELTO = 0.8;

/**
 * How far the fingertip must move, in palms, to fully raise or lower the arm. Less would be
 * tauter, but the tremor of the hand would show.
 */
const RECORRIDO = 0.4;
/**
 * Part of the travel that does not pull the arm. A relaxed hand does not lower the finger all
 * the way: without this margin, the arms would stay half raised.
 */
const DESCANSO = 0.35;

/**
 * Where each string hangs on the crossbar, and how much it rises and spreads out when pulled.
 * Without spreading, the puppet's hand would end up hidden behind its head.
 */
const HILOS: { dedo: Dedo; parte: Parte; x: number; alza: number; abre: number }[] = [
  { dedo: 'corazon', parte: 'cabeza', x: 0, alza: 0, abre: 0 },
  // As in real ones, the shoulders hang too: the torso follows the tilt of the hand.
  { dedo: 'corazon', parte: 'hombroA', x: 0.038, alza: 0, abre: 0 },
  { dedo: 'corazon', parte: 'hombroB', x: -0.038, alza: 0, abre: 0 },
  { dedo: 'indice', parte: 'manoA', x: 0.1, alza: 0.2, abre: 0.09 },
  { dedo: 'menique', parte: 'manoB', x: -0.1, alza: 0.2, abre: -0.09 },
  { dedo: 'pulgar', parte: 'rodillaA', x: 0.05, alza: 0.1, abre: 0.05 },
  { dedo: 'anular', parte: 'rodillaB', x: -0.05, alza: 0.1, abre: -0.05 },
];
/** In a hand with the index on the other side, each finger takes the part that is below it. */
const CRUCE: Record<Dedo, Dedo> = {
  pulgar: 'anular', indice: 'menique', corazon: 'corazon', anular: 'pulgar', menique: 'indice',
};

export interface HiloVisible {
  desde: Punto;
  hasta: Punto;
  /** How much it sags, in image heights: 0 if taut. */
  comba: number;
}

export interface MarionetaVisible {
  id: number;
  puntos: Record<Parte, Punto>;
  hilos: HiloVisible[];
  opacidad: number;
  /** Which outfit it wears: two at once never repeat. */
  traje: number;
  /** From 0, closed, to 1, open: it opens with the speed of the head. */
  boca: number;
  /** The hand has dropped it. */
  suelta: boolean;
  /** What has just happened, for the sound: pulling fingers, impacts and starting to rise. */
  notas: Dedo[];
  golpes: readonly Golpe[];
  recogida: boolean;
  /** From 0 to 1: how fast hands and feet move relative to the torso. */
  agitacion: number;
}

interface Marioneta {
  id: number;
  /** The hand that carries it, or the last one that did. */
  dueno: number;
  cruzada: boolean;
  /** From 0 to 1, how much each finger pulls its string. */
  tiron: Record<Dedo, number>;
  /** Finger height with the arm lowered. It shifts with the hand: any posture works. */
  base: { indice: number; menique: number };
  cierre: number;
  cuerpo: Cuerpo;
  mano: Tirones;
  hilos: Hilo[];
  lado: 1 | -1;
  /** From 0, just dropped, to 1, with the strings in place. */
  recogido: number;
  /** Extra string there was when it started to be picked up. */
  flojos: number[];
  suelta: boolean;
  perdida: number;
  opacidad: number;
  traje: number;
  boca: number;
  tirando: Set<Dedo>;
  notas: Dedo[];
  recogida: boolean;
}

/** One puppet per hand. Measured in image heights, not mirrored. */
export class Marionetas {
  private lista: Marioneta[] = [];
  private siguienteId = 1;
  private vistas = new Map<number, number>();

  actualizar(
    manos: readonly Mano[],
    suelo: number,
    aspecto: number,
    dt: number,
  ): readonly MarionetaVisible[] {
    const sinMarioneta: { id: number; lectura: Tirones }[] = [];
    const llevadas: Tirones[] = [];
    for (const m of this.lista) m.perdida += dt;
    for (const mano of manos) {
      const lectura = medirTirones(mano, aspecto);
      if (!(lectura.tamano > 0.01)) continue;
      const m = this.lista.find((una) => una.dueno === mano.id);
      if (m) {
        m.perdida = 0;
        seguir(m.mano, lectura, dt);
        llevadas.push(lectura);
      } else sinMarioneta.push({ id: mano.id, lectura });
    }
    this.repartir(sinMarioneta, llevadas, dt);

    for (const m of this.lista) {
      m.cierre = cerrada(m.mano, m.suelta ? RECOGER : SOLTAR) ? m.cierre + dt : 0;
      m.suelta = m.perdida > GRACIA || m.cierre > (m.suelta ? 0 : CERRAR);
      m.cuerpo.suelto = m.suelta;
      if (m.suelta) {
        m.recogido = 0;
        m.recogida = false;
        m.flojos.fill(SUELTO);
      } else {
        // It reels in from the actual slack: otherwise nothing would happen and then it would jerk.
        m.recogida = m.recogido === 0;
        if (m.recogida) {
          m.flojos = colgar(m).map((h, i) => sobra(m, h, i));
          m.hilos = colgar(m);
        }
        m.recogido = Math.min(1, m.recogido + dt / RECOGIDA);
      }
      tirar(m);
      m.notas = pulsar(m);
      const hilos = colgar(m);
      m.cuerpo.actualizar(m.hilos, hilos, suelo, dt);
      m.hilos = hilos;
      const grito = Math.min(1, Math.max(0, m.cuerpo.velocidad('cabeza') - 0.25) / 0.7);
      m.boca += (grito - m.boca) * (1 - Math.exp(-dt / (grito > m.boca ? 40 : 220)));
      const seVa = m.perdida > ESPERA;
      m.opacidad = Math.max(0, Math.min(1, m.opacidad + (seVa ? -dt : dt) / FUNDIDO));
    }
    this.lista = this.lista.filter((m) => m.perdida <= ESPERA || m.opacidad > 0);
    return this.lista.map(visible);
  }

  /**
   * The detector loses the hand and sees it again under another number. Before bringing out a new
   * puppet, the hand recovers the one left without an owner: never more puppets than hands.
   */
  private repartir(
    manos: { id: number; lectura: Tirones }[],
    llevadas: Tirones[],
    dt: number,
  ): void {
    const vistas = new Map<number, number>();
    for (const { id, lectura } of manos) {
      const lejos = (otra: Tirones) => Math.hypot(otra.x - lectura.x, otra.y - lectura.y);
      if (llevadas.some((otra) => lejos(otra) < otra.tamano * REPETIDA)) continue;
      const tiempo = (this.vistas.get(id) ?? 0) + dt;
      const lista = !cerrada(lectura, SOLTAR) && tiempo >= APARECER;
      const huerfana = this.lista
        .filter((m) => m.perdida > 0)
        .sort((a, b) => lejos(a.mano) - lejos(b.mano))[0];
      if (huerfana && (lista || (!huerfana.suelta && lejos(huerfana.mano) < CERCA))) {
        huerfana.dueno = id;
        huerfana.perdida = 0;
        if (huerfana.cruzada !== (lectura.lado !== huerfana.lado)) cruzar(huerfana);
        // On the floor the strings are loose: it can suddenly change hands without a jerk.
        if (huerfana.suelta) huerfana.mano = lectura;
      } else if (!huerfana && lista && (this.lista.length === 0 || tiempo >= APARECER_SEGUNDA)) {
        const traje = this.lista.some((m) => m.traje === 0) ? 1 : 0;
        this.lista.push(nueva(this.siguienteId++, id, lectura, traje));
      } else {
        vistas.set(id, tiempo);
        continue;
      }
      llevadas.push(lectura);
    }
    this.vistas = vistas;
  }
}

/** Moves the fingers around without moving the puppet: each part keeps the pull it had. */
function cruzar(m: Marioneta): void {
  const { dedos, alturas } = m.mano;
  m.cruzada = !m.cruzada;
  m.mano.dedos = {
    pulgar: dedos.anular, indice: dedos.menique, corazon: dedos.corazon,
    anular: dedos.pulgar, menique: dedos.indice,
  };
  m.mano.alturas = { indice: alturas.menique, menique: alturas.indice };
  m.base = { indice: m.base.menique, menique: m.base.indice };
}

function cerrada({ dedos }: Tirones, umbral: number): boolean {
  return Math.min(dedos.indice, dedos.corazon, dedos.anular, dedos.menique) > umbral;
}

function nueva(id: number, dueno: number, mano: Tirones, traje: number): Marioneta {
  return {
    id,
    dueno,
    cruzada: false,
    tiron: { pulgar: 0, indice: 0, corazon: 0, anular: 0, menique: 0 },
    base: { ...mano.alturas },
    cierre: 0,
    cuerpo: new Cuerpo(mano.x, mano.y + bajada(mano), mano.lado),
    // It comes out upright and then tilts with the hand: all at once, the strings would fling it.
    mano: { ...mano, giro: 0 },
    hilos: [],
    lado: mano.lado,
    recogido: 1,
    flojos: HILOS.map(() => 0),
    suelta: false,
    perdida: 0,
    opacidad: 0,
    traje,
    boca: 0,
    tirando: new Set(),
    notas: [],
    recogida: false,
  };
}

/**
 * Raising the index or little finger raises its arm. The base drops with the finger and rises
 * with it once the limit is reached, so a small movement is always enough from wherever it is.
 * Knees work the other way, by bending thumb and ring finger: an open hand must leave it standing.
 */
function tirar({ mano, base, tiron, recogido }: Marioneta): void {
  for (const dedo of ['indice', 'menique'] as const) {
    const altura = mano.alturas[dedo];
    base[dedo] = recogido < 1
      ? altura
      : Math.max(altura - RECORRIDO, Math.min(altura, base[dedo]));
    const subida = (altura - base[dedo]) / RECORRIDO;
    tiron[dedo] = Math.max(0, (subida - DESCANSO) / (1 - DESCANSO));
  }
  tiron.pulgar = mano.dedos.pulgar;
  tiron.anular = mano.dedos.anular;
}

/** Fingers that have just pulled. To repeat the note they must be loosened. */
function pulsar({ tiron, tirando, recogido }: Marioneta): Dedo[] {
  const notas: Dedo[] = [];
  for (const { dedo, alza } of HILOS) {
    if (alza === 0) continue;
    if (tiron[dedo] < 0.3) tirando.delete(dedo);
    if (tiron[dedo] < 0.6 || tirando.has(dedo)) continue;
    tirando.add(dedo);
    if (recogido === 1) notas.push(dedo);
  }
  return notas;
}

/** From the center of the hand to the head: below the wrist, at any distance. */
function bajada({ tamano }: Tirones): number {
  return Math.max(0.13, Math.min(0.3, tamano * 1.1));
}

function seguir(m: Tirones, lectura: Tirones, dt: number): void {
  const avance = 1 - Math.exp(-dt / RETRASO);
  const avanceDedos = 1 - Math.exp(-dt / RETRASO_DEDOS);
  const dx = (lectura.x - m.x) * avance;
  const dy = (lectura.y - m.y) * avance;
  const frena = Math.min(1, (VELOCIDAD * dt) / 1000 / (Math.hypot(dx, dy) || 1));
  m.x += dx * frena;
  m.y += dy * frena;
  m.giro += (lectura.giro - m.giro) * avance;
  m.tamano += (lectura.tamano - m.tamano) * avanceDedos;
  m.alturas.indice += (lectura.alturas.indice - m.alturas.indice) * avanceDedos;
  m.alturas.menique += (lectura.alturas.menique - m.alturas.menique) * avanceDedos;
  for (const { dedo } of HILOS) {
    m.dedos[dedo] += (lectura.dedos[dedo] - m.dedos[dedo]) * avanceDedos;
    m.puntas[dedo] = {
      x: m.puntas[dedo].x + (lectura.puntas[dedo].x - m.puntas[dedo].x) * avance,
      y: m.puntas[dedo].y + (lectura.puntas[dedo].y - m.puntas[dedo].y) * avance,
    };
  }
}

/**
 * The strings hang from an imaginary crossbar that turns with the hand, not from the fingertips:
 * a small finger movement moves the whole arm, and the tremor does not reach the puppet.
 */
function colgar({ mano, lado, recogido, flojos, tiron, cruzada }: Marioneta): Hilo[] {
  const cae = bajada(mano);
  const coseno = Math.cos(mano.giro);
  const seno = Math.sin(mano.giro);
  return HILOS.map(({ dedo, parte, x, alza, abre }, i) => {
    const reposo = REPOSO[parte];
    const tira = tiron[cruzada ? CRUCE[dedo] : dedo];
    const largo = Math.hypot(Math.abs(x) - Math.abs(reposo.x), cae + reposo.y);
    const tenso = largo - alza * tira;
    // The torso rises first: if the feet pulled earlier, it would end up hanging upside down.
    const t = Math.max(0, Math.min(1, alza ? recogido * 2 - 1 : recogido * 2));
    // It slows down more gently than gravity: otherwise the puppet would be flung up at the top.
    const flojo = flojos[i]! * (1 - t) ** 2;
    const fuera = (x + abre * tira) * lado;
    return {
      parte,
      x: mano.x + fuera * coseno,
      y: mano.y + fuera * seno,
      largo: tenso + flojo,
    };
  });
}

/** What a string without slack is missing to reach its part. */
function sobra(m: Marioneta, hilo: Hilo, i: number): number {
  const p = m.cuerpo.puntos[hilo.parte];
  return Math.max(0, Math.hypot(p.x - hilo.x, p.y - hilo.y) - (hilo.largo - m.flojos[i]!));
}

function visible(m: Marioneta): MarionetaVisible {
  return {
    id: m.id,
    puntos: m.cuerpo.puntos,
    opacidad: m.opacidad,
    traje: m.traje,
    boca: m.boca,
    suelta: m.suelta,
    notas: m.notas,
    golpes: m.cuerpo.golpes,
    recogida: m.recogida,
    agitacion: m.cuerpo.agitacion(),
    hilos: m.hilos.map((hilo, i) => {
      const hasta = m.cuerpo.puntos[hilo.parte];
      const holgura = hilo.largo - Math.hypot(hasta.x - hilo.x, hasta.y - hilo.y);
      return {
        desde: m.mano.puntas[m.cruzada ? CRUCE[HILOS[i]!.dedo] : HILOS[i]!.dedo],
        hasta,
        comba: Math.max(0, Math.min(0.12, holgura * 0.6)),
      };
    }),
  };
}
