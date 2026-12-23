import type { Mano } from '../../base/manos';
import { Cuerpo, REPOSO, type Golpe, type Hilo, type Parte, type Punto } from './cuerpo';
import { medirTirones, type Dedo, type Tirones } from './hilos';

/** Milisegundos de mano visible antes de sacar un muñeco: pasar por delante no saca ninguno. */
const APARECER = 250;
/** Un fallo de detección más corto que esto no suelta los hilos. */
const GRACIA = 250;
/** Sin mano, se queda en el suelo este tiempo antes de irse. */
const ESPERA = 2500;
const FUNDIDO = 300;
/** Milisegundos que tarda en seguir a la mano: filtra el temblor sin que se note el retraso. */
const RETRASO = 45;
const RETRASO_DEDOS = 70;
/** Altos de imagen por segundo. Más deprisa es un salto del detector, y daría un latigazo. */
const VELOCIDAD = 4;
/** Con los cuatro dedos por encima, la mano suelta el muñeco; por debajo, lo recoge. */
const SOLTAR = 0.85;
const RECOGER = 0.6;
/** Milisegundos que tardan los hilos en levantarlo del suelo. */
const RECOGIDA = 1400;
/** Hilo que da la mano al soltar, en altos de imagen. */
const SUELTO = 0.8;

/**
 * Dónde cuelga cada hilo en la cruceta, y cuánto sube y se abre hacia fuera al doblar el dedo. Sin
 * abrirse, la mano del muñeco acabaría escondida detrás de su cabeza.
 */
const HILOS: { dedo: Dedo; parte: Parte; x: number; alza: number; abre: number }[] = [
  { dedo: 'corazon', parte: 'cabeza', x: 0, alza: 0, abre: 0 },
  // Como en las de verdad, los hombros también cuelgan: el tronco sigue la inclinación de la mano.
  { dedo: 'corazon', parte: 'hombroA', x: 0.038, alza: 0, abre: 0 },
  { dedo: 'corazon', parte: 'hombroB', x: -0.038, alza: 0, abre: 0 },
  { dedo: 'indice', parte: 'manoA', x: 0.1, alza: 0.21, abre: 0.08 },
  { dedo: 'menique', parte: 'manoB', x: -0.1, alza: 0.21, abre: -0.08 },
  { dedo: 'pulgar', parte: 'rodillaA', x: 0.05, alza: 0.1, abre: 0.05 },
  { dedo: 'anular', parte: 'rodillaB', x: -0.05, alza: 0.1, abre: -0.05 },
];
/** En reposo los hilos de manos y rodillas van justos: tensos, le abrirían los brazos. */
const HOLGURA = 0.004;

export interface HiloVisible {
  desde: Punto;
  hasta: Punto;
  /** Cuánto cuelga, en altos de imagen: 0 si está tenso. */
  comba: number;
}

export interface MarionetaVisible {
  id: number;
  puntos: Record<Parte, Punto>;
  hilos: HiloVisible[];
  opacidad: number;
  /** Cuál de los atuendos lleva: dos a la vez nunca repiten. */
  traje: number;
  /** De 0, cerrada, a 1, abierta: se abre con la velocidad de la cabeza. */
  boca: number;
  /** La mano la ha dejado caer. */
  suelta: boolean;
  /** Lo que acaba de pasar, para el sonido: dedos doblados, choques y si empieza a levantarse. */
  notas: Dedo[];
  golpes: readonly Golpe[];
  recogida: boolean;
  /** De 0 a 1: lo deprisa que se mueven manos y pies respecto al tronco. */
  agitacion: number;
}

interface Marioneta {
  cuerpo: Cuerpo;
  mano: Tirones;
  hilos: Hilo[];
  lado: 1 | -1;
  /** De 0, recién suelta, a 1, con los hilos en su sitio. */
  recogido: number;
  /** Hilo de más que había al empezar a recogerla. */
  flojos: number[];
  suelta: boolean;
  perdida: number;
  opacidad: number;
  traje: number;
  boca: number;
  doblados: Set<Dedo>;
  notas: Dedo[];
  recogida: boolean;
}

/** Una marioneta por mano. Mide en altos de imagen, sin espejo. */
export class Marionetas {
  private porMano = new Map<number, Marioneta>();
  private vistas = new Map<number, number>();

  actualizar(
    manos: readonly Mano[],
    suelo: number,
    aspecto: number,
    dt: number,
  ): readonly MarionetaVisible[] {
    const vistas = new Map<number, number>();
    for (const mano of manos) {
      const lectura = medirTirones(mano, aspecto);
      if (!(lectura.tamano > 0.01)) continue;
      const m = this.porMano.get(mano.id);
      if (m) {
        m.perdida = 0;
        seguir(m.mano, lectura, dt);
        continue;
      }
      const tiempo = (this.vistas.get(mano.id) ?? 0) + dt;
      vistas.set(mano.id, tiempo);
      if (tiempo < APARECER || cerrada(lectura, SOLTAR)) continue;
      const usados = [...this.porMano.values()].map((otra) => otra.traje);
      const traje = usados.includes(0) ? 1 : 0;
      this.porMano.set(mano.id, nueva(lectura, traje));
    }
    this.vistas = vistas;

    for (const [id, m] of this.porMano) {
      if (!manos.some((mano) => mano.id === id)) m.perdida += dt;
      m.suelta = m.perdida > GRACIA || cerrada(m.mano, m.suelta ? RECOGER : SOLTAR);
      m.cuerpo.suelto = m.suelta;
      if (m.suelta) {
        m.recogido = 0;
        m.recogida = false;
        m.flojos.fill(SUELTO);
      } else {
        // Recoge desde lo que cuelga de verdad: si no, no pasaría nada y luego daría un tirón.
        m.recogida = m.recogido === 0;
        if (m.recogida) {
          m.flojos = colgar(m).map((h, i) => sobra(m, h, i));
          m.hilos = colgar(m);
        }
        m.recogido = Math.min(1, m.recogido + dt / RECOGIDA);
      }
      m.notas = pulsar(m);
      const hilos = colgar(m);
      m.cuerpo.actualizar(m.hilos, hilos, suelo, dt);
      m.hilos = hilos;
      const grito = Math.min(1, Math.max(0, m.cuerpo.velocidad('cabeza') - 0.25) / 0.7);
      m.boca += (grito - m.boca) * (1 - Math.exp(-dt / (grito > m.boca ? 40 : 220)));
      const seVa = m.perdida > ESPERA;
      m.opacidad = Math.max(0, Math.min(1, m.opacidad + (seVa ? -dt : dt) / FUNDIDO));
      if (seVa && m.opacidad === 0) this.porMano.delete(id);
    }
    return [...this.porMano].map(([id, m]) => visible(id, m));
  }
}

function cerrada({ dedos }: Tirones, umbral: number): boolean {
  return Math.min(dedos.indice, dedos.corazon, dedos.anular, dedos.menique) > umbral;
}

function nueva(mano: Tirones, traje: number): Marioneta {
  return {
    cuerpo: new Cuerpo(mano.x, mano.y + bajada(mano), mano.lado),
    mano,
    hilos: [],
    lado: mano.lado,
    recogido: 1,
    flojos: HILOS.map(() => 0),
    suelta: false,
    perdida: 0,
    opacidad: 0,
    traje,
    boca: 0,
    doblados: new Set(),
    notas: [],
    recogida: false,
  };
}

/** Dedos que se acaban de doblar. Para repetir la nota hay que estirarlos. */
function pulsar({ mano, doblados, suelta }: Marioneta): Dedo[] {
  const notas: Dedo[] = [];
  for (const { dedo, alza } of HILOS) {
    if (alza === 0) continue;
    if (mano.dedos[dedo] < 0.3) doblados.delete(dedo);
    if (mano.dedos[dedo] < 0.55 || doblados.has(dedo)) continue;
    doblados.add(dedo);
    if (!suelta) notas.push(dedo);
  }
  return notas;
}

/** Del centro de la mano a la cabeza: por debajo de la muñeca, a cualquier distancia. */
function bajada({ tamano }: Tirones): number {
  return Math.max(0.14, Math.min(0.34, tamano * 1.3));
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
  for (const { dedo } of HILOS) {
    m.dedos[dedo] += (lectura.dedos[dedo] - m.dedos[dedo]) * avanceDedos;
    m.puntas[dedo] = {
      x: m.puntas[dedo].x + (lectura.puntas[dedo].x - m.puntas[dedo].x) * avance,
      y: m.puntas[dedo].y + (lectura.puntas[dedo].y - m.puntas[dedo].y) * avance,
    };
  }
}

/**
 * Los hilos salen de una cruceta imaginaria que gira con la mano, no de las puntas: al doblar un
 * dedo su punta baja, y con hilos de verdad el brazo bajaría en vez de subir.
 */
function colgar({ mano, lado, recogido, flojos }: Marioneta): Hilo[] {
  const cae = bajada(mano);
  const coseno = Math.cos(mano.giro);
  const seno = Math.sin(mano.giro);
  return HILOS.map(({ dedo, parte, x, alza, abre }, i) => {
    const reposo = REPOSO[parte];
    const largo = Math.hypot(Math.abs(x) - Math.abs(reposo.x), cae + reposo.y);
    const tenso = largo + (alza ? HOLGURA : 0) - alza * mano.dedos[dedo];
    // Primero sube el tronco: si tirasen antes los pies, quedaría colgando boca abajo.
    const t = Math.max(0, Math.min(1, alza ? recogido * 2 - 1 : recogido * 2));
    // Frena más despacio que la gravedad: si no, el muñeco saldría lanzado al llegar arriba.
    const flojo = flojos[i]! * (1 - t) ** 2;
    const fuera = (x + abre * mano.dedos[dedo]) * lado;
    return {
      parte,
      x: mano.x + fuera * coseno,
      y: mano.y + fuera * seno,
      largo: tenso + flojo,
    };
  });
}

/** Lo que le falta a un hilo sin holgura para llegar a su parte. */
function sobra(m: Marioneta, hilo: Hilo, i: number): number {
  const p = m.cuerpo.puntos[hilo.parte];
  return Math.max(0, Math.hypot(p.x - hilo.x, p.y - hilo.y) - (hilo.largo - m.flojos[i]!));
}

function visible(id: number, m: Marioneta): MarionetaVisible {
  return {
    id,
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
        desde: m.mano.puntas[HILOS[i]!.dedo],
        hasta,
        comba: Math.max(0, Math.min(0.12, holgura * 0.6)),
      };
    }),
  };
}
