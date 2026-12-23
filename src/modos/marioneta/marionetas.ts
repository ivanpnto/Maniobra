import type { Mano } from '../../base/manos';
import { Cuerpo, REPOSO, type Golpe, type Hilo, type Parte, type Punto } from './cuerpo';
import { medirTirones, type Dedo, type Tirones } from './hilos';

/** Milisegundos de mano visible antes de sacar un muñeco: pasar por delante no saca ninguno. */
const APARECER = 250;
/** Para la segunda se pide más: suele ser la otra mano, que solo asoma, o un error del detector. */
const APARECER_SEGUNDA = 700;
/** Un fallo de detección más corto que esto no suelta los hilos. */
const GRACIA = 700;
/** Si la mano vuelve a esta distancia, en altos de imagen, sigue como si nada. */
const CERCA = 0.35;
/** Dos manos más juntas que esto, en palmas, son la misma detectada dos veces. */
const REPETIDA = 0.8;
/** Sin mano, se queda en el suelo este tiempo antes de irse. */
const ESPERA = 2500;
const FUNDIDO = 300;
/** Milisegundos que tarda en seguir a la mano: filtra el temblor sin que se note el retraso. */
const RETRASO = 45;
const RETRASO_DEDOS = 45;
/** Altos de imagen por segundo. Más deprisa es un salto del detector, y daría un latigazo. */
const VELOCIDAD = 4;
/** Con los cuatro dedos por encima, la mano suelta el muñeco; por debajo, lo recoge. */
const SOLTAR = 0.85;
const RECOGER = 0.6;
/** Milisegundos con el puño cerrado: un parpadeo del detector no la tira. */
const CERRAR = 100;
/** Milisegundos que tardan los hilos en levantarlo del suelo. */
const RECOGIDA = 1400;
/** Hilo que da la mano al soltar, en altos de imagen. */
const SUELTO = 0.8;

/**
 * Lo que hay que mover la punta del dedo, en palmas, para subir o bajar el brazo del todo. Menos
 * sería más tenso, pero el temblor de la mano se notaría.
 */
const RECORRIDO = 0.4;
/**
 * Parte del recorrido que no tira del brazo. Una mano relajada no baja el dedo del todo: sin este
 * margen, los brazos se quedarían a medio subir.
 */
const DESCANSO = 0.35;

/**
 * Dónde cuelga cada hilo en la cruceta, y cuánto sube y se abre hacia fuera al tirar de él. Sin
 * abrirse, la mano del muñeco acabaría escondida detrás de su cabeza.
 */
const HILOS: { dedo: Dedo; parte: Parte; x: number; alza: number; abre: number }[] = [
  { dedo: 'corazon', parte: 'cabeza', x: 0, alza: 0, abre: 0 },
  // Como en las de verdad, los hombros también cuelgan: el tronco sigue la inclinación de la mano.
  { dedo: 'corazon', parte: 'hombroA', x: 0.038, alza: 0, abre: 0 },
  { dedo: 'corazon', parte: 'hombroB', x: -0.038, alza: 0, abre: 0 },
  { dedo: 'indice', parte: 'manoA', x: 0.1, alza: 0.2, abre: 0.09 },
  { dedo: 'menique', parte: 'manoB', x: -0.1, alza: 0.2, abre: -0.09 },
  { dedo: 'pulgar', parte: 'rodillaA', x: 0.05, alza: 0.1, abre: 0.05 },
  { dedo: 'anular', parte: 'rodillaB', x: -0.05, alza: 0.1, abre: -0.05 },
];
/** En una mano con el índice al otro lado, cada dedo lleva la parte que le queda debajo. */
const CRUCE: Record<Dedo, Dedo> = {
  pulgar: 'anular', indice: 'menique', corazon: 'corazon', anular: 'pulgar', menique: 'indice',
};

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
  /** Lo que acaba de pasar, para el sonido: dedos que tiran, choques y si empieza a levantarse. */
  notas: Dedo[];
  golpes: readonly Golpe[];
  recogida: boolean;
  /** De 0 a 1: lo deprisa que se mueven manos y pies respecto al tronco. */
  agitacion: number;
}

interface Marioneta {
  id: number;
  /** La mano que la lleva, o la última que la llevó. */
  dueno: number;
  cruzada: boolean;
  /** De 0 a 1, lo que tira cada dedo de su hilo. */
  tiron: Record<Dedo, number>;
  /** Altura del dedo con el brazo bajado. Se desplaza con la mano: vale cualquier postura. */
  base: { indice: number; menique: number };
  cierre: number;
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
  tirando: Set<Dedo>;
  notas: Dedo[];
  recogida: boolean;
}

/** Una marioneta por mano. Mide en altos de imagen, sin espejo. */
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
        // Recoge desde lo que cuelga de verdad: si no, no pasaría nada y luego daría un tirón.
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
   * El detector pierde la mano y la vuelve a ver con otro número. Antes de sacar un muñeco nuevo,
   * la mano recupera el que se quedó sin dueño: nunca hay más muñecos que manos.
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
        // En el suelo los hilos están flojos: puede cambiar de mano de golpe sin dar un tirón.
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

/** Cambia los dedos de sitio sin mover el muñeco: cada parte sigue con el tirón que tenía. */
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
    // Sale derecha y luego se inclina con la mano: de golpe, los hilos la lanzarían.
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
 * Levantar el índice o el meñique levanta su brazo. La base baja con el dedo y sube con él cuando
 * ya ha llegado al tope, así que siempre basta con moverlo un poco desde donde esté. Las rodillas
 * van al revés, doblando pulgar y anular: con la mano abierta debe quedarse de pie.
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

/** Dedos que acaban de tirar. Para repetir la nota hay que aflojarlos. */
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

/** Del centro de la mano a la cabeza: por debajo de la muñeca, a cualquier distancia. */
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
 * Los hilos salen de una cruceta imaginaria que gira con la mano, no de las puntas: así un
 * movimiento pequeño del dedo mueve el brazo entero y el temblor no llega al muñeco.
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
    // Primero sube el tronco: si tirasen antes los pies, quedaría colgando boca abajo.
    const t = Math.max(0, Math.min(1, alza ? recogido * 2 - 1 : recogido * 2));
    // Frena más despacio que la gravedad: si no, el muñeco saldría lanzado al llegar arriba.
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

/** Lo que le falta a un hilo sin holgura para llegar a su parte. */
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
