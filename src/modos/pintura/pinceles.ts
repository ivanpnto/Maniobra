import type { Mano } from '../../base/manos';

/** A brushstroke segment, in image heights and not mirrored. */
export interface Trazo {
  x0: number;
  y0: number;
  x: number;
  y: number;
  /** Image heights per second. */
  vx: number;
  vy: number;
  color: number;
  /** A bent finger pushes the paint but does not release any more. */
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

/** Seconds per step. Always the same: the paint moves equally on any screen. */
export const PASO = 1 / 60;
/** After a hiccup, not all the lost time is made up: that would only prolong the next one. */
const PASOS_MAXIMOS = 4;
/** Seconds it takes to follow the fingertip: joins the camera images and filters the tremor. */
const RETRASO = 0.035;
/** Image heights. A bigger jump comes from the detector, and would leave a line nobody painted. */
const SALTO = 0.3;
/** Image heights per second. Any faster and the paint would be flung away. */
const VELOCIDAD = 2.5;
/** Below this, the finger is still and only trembling. */
const QUIETO = 0.0004;
/** Between these two values the finger stays as it was: half bent, the stroke does not flicker. */
const ESTIRADO = 0.97;
const DOBLADO = 0.88;
/** From the thumb to the middle knuckle, in palms. It rests nearby when pointing. */
const PULGAR_FUERA = 0.68;
const PULGAR_DENTRO = 0.58;

/** Tip and the joint it is compared with. The thumb is handled separately. */
const DEDOS = [
  [4, 0], [8, 6], [12, 10], [16, 14], [20, 18],
] as const;
export const COLORES = DEDOS.length;

interface Pincel {
  yemas: Yema[];
}

/** Turns hands into brushstrokes. It knows nothing about the GPU. */
export class Pinceles {
  private pinceles = new Map<number, Pincel>();
  /** Center of each hand with its four fingers bent; the thumb does not matter. */
  punos: Lugar[] = [];
  private sobra = 0;

  get yemas(): Yema[] {
    return [...this.pinceles.values()].flatMap((p) => p.yemas);
  }

  /** Returns the strokes of each simulation step; often there is only one. */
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
  /** How extended it is, and from where it counts as extended and as bent. */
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
    // The thumb does not bend towards the wrist: it closes over the palm.
    return nudillo === 0
      ? { ...lugar, estirado: d(punta, 9) / palma, si: PULGAR_FUERA, no: PULGAR_DENTRO }
      : { ...lugar, estirado: d(punta, 0) / (d(nudillo, 0) || 1e-6), si: ESTIRADO, no: DOBLADO };
  });
}

function nuevo(mano: Mano, lectura: Lectura[]): Pincel {
  // Each hand starts the palette elsewhere: two equal fingers thus have different colors.
  // It is decided on appearing: even if the side is corrected later, the stroke keeps its color.
  const giro = mano.lado === 'derecha' ? 0 : 2;
  const yemas = lectura.map(({ x, y }, i) => ({ x, y, color: (i + giro) % COLORES, pinta: false }));
  decidir(yemas, lectura);
  return { yemas };
}

/** Which fingers release paint. */
function decidir(yemas: Yema[], lectura: Lectura[]): void {
  yemas.forEach((yema, i) => {
    const { estirado, si, no } = lectura[i]!;
    yema.pinta = estirado > (yema.pinta ? no : si);
  });
  // In a fist the thumb stays outside and looks extended: it only paints alongside another finger.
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
