import type { Mano } from '../../base/manos';

/** Un tramo de pincelada, en altos de imagen y sin espejo. */
export interface Trazo {
  x0: number;
  y0: number;
  x: number;
  y: number;
  /** Altos de imagen por segundo. */
  vx: number;
  vy: number;
  color: number;
  /** Un dedo doblado empuja la pintura, pero no suelta más. */
  pinta: boolean;
}

export interface Lugar {
  x: number;
  y: number;
}

export interface Yema extends Lugar {
  color: number;
  pinta: boolean;
}

/** Segundos de cada paso. Siempre igual: la pintura se mueve lo mismo en cualquier pantalla. */
export const PASO = 1 / 60;
/** Tras un tirón no se recupera todo el tiempo perdido: solo alargaría el siguiente. */
const PASOS_MAXIMOS = 4;
/** Segundos que tarda en seguir a la yema: une las imágenes de la cámara y filtra el temblor. */
const RETRASO = 0.035;
/** Altos de imagen. Un salto mayor es del detector, y dejaría una raya que nadie ha pintado. */
const SALTO = 0.3;
/** Altos de imagen por segundo. Más deprisa, la pintura saldría disparada. */
const VELOCIDAD = 2.5;
/** Por debajo, el dedo está quieto y solo tiembla. */
const QUIETO = 0.0004;
/** Entre estos dos valores el dedo sigue como estaba: a medio doblar, el trazo no parpadea. */
const ESTIRADO = 0.97;
const DOBLADO = 0.88;
/** Del pulgar al nudillo del corazón, en palmas. Al señalar se apoya cerca, sin llegar a tocarlo. */
const PULGAR_FUERA = 0.68;
const PULGAR_DENTRO = 0.58;

/** Punta y articulación con la que se compara. El pulgar va aparte. */
const DEDOS = [
  [4, 0], [8, 6], [12, 10], [16, 14], [20, 18],
] as const;
export const COLORES = DEDOS.length;

interface Pincel {
  yemas: Yema[];
}

/** Convierte las manos en pinceladas. No sabe nada de la gráfica. */
export class Pinceles {
  private pinceles = new Map<number, Pincel>();
  /** Centro de cada mano con los cuatro dedos doblados; el pulgar da igual. */
  punos: Lugar[] = [];
  private sobra = 0;

  get yemas(): Yema[] {
    return [...this.pinceles.values()].flatMap((p) => p.yemas);
  }

  /** Devuelve los trazos de cada paso de la simulación; a menudo es solo uno. */
  actualizar(manos: readonly Mano[], aspecto: number, dt: number): Trazo[][] {
    const vivos = new Map<number, Pincel>();
    const destinos = manos.map((mano) => {
      const lectura = leer(mano, aspecto);
      const pincel = this.pinceles.get(mano.id) ?? nuevo(mano, lectura);
      vivos.set(mano.id, pincel);
      const { x, y } = mano.puntos[9]!;
      return { pincel, lectura, centro: { x: x * aspecto, y } };
    });
    this.pinceles = vivos;
    this.punos = destinos
      .filter(({ lectura }) => lectura.slice(1).every((dedo) => dedo.estirado < dedo.no))
      .map(({ centro }) => centro);

    this.sobra += dt / 1000;
    const pasos = Math.floor(this.sobra / PASO + 1e-6);
    this.sobra = Math.max(0, this.sobra - pasos * PASO);
    return Array.from({ length: Math.min(pasos, PASOS_MAXIMOS) }, () =>
      destinos.flatMap(({ pincel, lectura }) => mover(pincel, lectura)),
    );
  }
}

interface Lectura {
  x: number;
  y: number;
  /** Lo estirado que está, y desde dónde cuenta como estirado y como doblado. */
  estirado: number;
  si: number;
  no: number;
}

function leer({ puntos }: Mano, aspecto: number): Lectura[] {
  const d = (a: number, b: number) =>
    Math.hypot((puntos[a]!.x - puntos[b]!.x) * aspecto, puntos[a]!.y - puntos[b]!.y);
  const palma = Math.max(d(0, 9), d(5, 17), 1e-6);
  return DEDOS.map(([punta, nudillo]) => {
    const { x, y } = puntos[punta]!;
    const lugar = { x: x * aspecto, y };
    // El pulgar no se dobla hacia la muñeca: se cierra sobre la palma.
    return nudillo === 0
      ? { ...lugar, estirado: d(punta, 9) / palma, si: PULGAR_FUERA, no: PULGAR_DENTRO }
      : { ...lugar, estirado: d(punta, 0) / (d(nudillo, 0) || 1e-6), si: ESTIRADO, no: DOBLADO };
  });
}

function nuevo(mano: Mano, lectura: Lectura[]): Pincel {
  // Cada mano empieza la paleta en otro sitio: así dos dedos iguales no llevan el mismo color.
  // Se decide al aparecer: aunque luego se corrija el lado, el trazo no cambia de color.
  const giro = mano.lado === 'derecha' ? 0 : 2;
  const yemas = lectura.map(({ x, y }, i) => ({ x, y, color: (i + giro) % COLORES, pinta: false }));
  decidir(yemas, lectura);
  return { yemas };
}

/** Qué dedos sueltan pintura. */
function decidir(yemas: Yema[], lectura: Lectura[]): void {
  yemas.forEach((yema, i) => {
    const { estirado, si, no } = lectura[i]!;
    yema.pinta = estirado > (yema.pinta ? no : si);
  });
  // En un puño el pulgar queda por fuera y parece estirado: solo pinta si acompaña a otro dedo.
  const [pulgar, ...resto] = yemas;
  if (!resto.some((yema) => yema.pinta)) pulgar!.pinta = false;
}

function mover({ yemas }: Pincel, lectura: Lectura[]): Trazo[] {
  const trazos: Trazo[] = [];
  const avance = 1 - Math.exp(-PASO / RETRASO);
  decidir(yemas, lectura);
  yemas.forEach((yema, i) => {
    const { x, y } = lectura[i]!;
    const { x: x0, y: y0 } = yema;
    if (Math.hypot(x - x0, y - y0) > SALTO) {
      yema.x = x;
      yema.y = y;
      return;
    }
    yema.x += (x - x0) * avance;
    yema.y += (y - y0) * avance;
    const largo = Math.hypot(yema.x - x0, yema.y - y0);
    if (largo < QUIETO) return;
    const rapidez = Math.min(VELOCIDAD, largo / PASO) / largo;
    trazos.push({
      x0, y0, x: yema.x, y: yema.y,
      vx: (yema.x - x0) * rapidez, vy: (yema.y - y0) * rapidez,
      color: yema.color, pinta: yema.pinta,
    });
  });
  return trazos;
}
