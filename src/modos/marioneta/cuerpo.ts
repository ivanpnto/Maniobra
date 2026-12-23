/** The moving parts. A is the side of the index finger and B that of the little finger. */
export const PARTES = [
  'cabeza', 'hombroA', 'hombroB', 'caderaA', 'caderaB',
  'codoA', 'codoB', 'manoA', 'manoB', 'rodillaA', 'rodillaB', 'pieA', 'pieB',
] as const;
export type Parte = (typeof PARTES)[number];

export interface Punto {
  x: number;
  y: number;
}

/** The puppet at rest, in image heights and from the center of the head. */
export const REPOSO: Record<Parte, Punto> = {
  cabeza: { x: 0, y: 0 },
  hombroA: { x: 0.038, y: 0.068 },
  hombroB: { x: -0.038, y: 0.068 },
  caderaA: { x: 0.024, y: 0.165 },
  caderaB: { x: -0.024, y: 0.165 },
  codoA: { x: 0.066, y: 0.122 },
  codoB: { x: -0.066, y: 0.122 },
  manoA: { x: 0.078, y: 0.184 },
  manoB: { x: -0.078, y: 0.184 },
  rodillaA: { x: 0.032, y: 0.245 },
  rodillaB: { x: -0.032, y: 0.245 },
  pieA: { x: 0.036, y: 0.325 },
  pieB: { x: -0.036, y: 0.325 },
};

/** Rigid pieces. The torso has the diagonals, so it does not fold. */
const PALOS: [Parte, Parte][] = [
  ['cabeza', 'hombroA'], ['cabeza', 'hombroB'], ['hombroA', 'hombroB'],
  ['caderaA', 'caderaB'], ['hombroA', 'caderaA'], ['hombroB', 'caderaB'],
  ['hombroA', 'caderaB'], ['hombroB', 'caderaA'],
  ['hombroA', 'codoA'], ['codoA', 'manoA'], ['hombroB', 'codoB'], ['codoB', 'manoB'],
  ['caderaA', 'rodillaA'], ['rodillaA', 'pieA'], ['caderaB', 'rodillaB'], ['rodillaB', 'pieB'],
];
const LARGO = PALOS.map(([a, b]) => distancia(REPOSO[a], REPOSO[b]));
/** How much each part weighs: with a heavy torso, an arm does not drag the whole puppet. */
const PESO: Record<Parte, number> = {
  cabeza: 3, hombroA: 3, hombroB: 3, caderaA: 3, caderaB: 3, codoA: 1, codoB: 1,
  manoA: 1, manoB: 1, rodillaA: 1, rodillaB: 1, pieA: 1.2, pieB: 1.2,
};

/** Image heights per second squared. */
const GRAVEDAD = 2.6;
/**
 * Air drag, per second. Without it, the puppet would never stop swinging; when released there is
 * hardly any, so that it drops straight down.
 */
const AIRE = 7;
const AIRE_SUELTO = 0.8;
/** Short steps, always equal, in seconds: it moves the same at any screen refresh rate. */
const PASO = 1 / 480;
const REPASOS = 6;
/**
 * Share of the error that the string of a hand or knee corrects in each pass. It is softer than
 * the bones: in a jolt the string gives way, and the arm does not stretch.
 */
const CEDE = 0.15;
/** Nothing goes faster: a detector jump does not blow it up. */
const TOPE = 6;

/** A string pulls but does not push: it only acts when taut. */
export interface Hilo extends Punto {
  parte: Parte;
  largo: number;
}

/** An impact against the floor, with strength from 0 to 1. */
export interface Golpe {
  parte: Parte;
  fuerza: number;
}
/** Image heights per second: any slower, and the bone lands silently. */
const CHOCAR = 0.3;
/** Milliseconds before the same bone can sound again. */
const ENTRE_GOLPES = 140;

interface Nodo extends Punto {
  /** Time left until it can sound again. */
  mudo: number;
  antesX: number;
  antesY: number;
}

export class Cuerpo {
  readonly puntos = {} as Record<Parte, Nodo>;
  /** Those of the last update. */
  golpes: Golpe[] = [];
  /** Nobody is holding the strings. */
  suelto = false;
  private sobra = 0;

  /** `lado` puts part A on the right, with 1, or on the left, with -1. */
  constructor(x: number, y: number, lado: 1 | -1 = 1) {
    for (const parte of PARTES) {
      const p = { x: x + REPOSO[parte].x * lado, y: y + REPOSO[parte].y };
      this.puntos[parte] = { ...p, antesX: p.x, antesY: p.y, mudo: 0 };
    }
  }

  /** `suelo`, in image heights. The strings move gradually from where they were. */
  actualizar(antes: readonly Hilo[], hilos: readonly Hilo[], suelo: number, dt: number): void {
    this.golpes = [];
    for (const parte of PARTES) this.puntos[parte].mudo -= dt;
    this.sobra += dt / 1000;
    const pasos = Math.floor(this.sobra / PASO);
    this.sobra -= pasos * PASO;
    // The air moves with the hand: it damps the swinging without leaving the puppet behind.
    const [desde, hasta] = this.suelto ? [] : [antes[0], hilos[0]];
    const vientoX = desde && hasta ? (hasta.x - desde.x) / pasos : 0;
    const vientoY = desde && hasta ? (hasta.y - desde.y) / pasos : 0;
    for (let i = 1; i <= pasos; i++) {
      this.mover(vientoX, vientoY);
      // Joining a piece shifts its neighbors a little: going over them spreads the error.
      for (let r = 0; r < REPASOS; r++) {
        hilos.forEach((hilo, n) => this.tirar(antes[n] ?? hilo, hilo, i / pasos));
        PALOS.forEach(([a, b], n) => this.unir(a, b, LARGO[n]!));
      }
      this.pisar(suelo);
    }
  }

  /** In image heights per second. */
  velocidad(parte: Parte): number {
    const n = this.puntos[parte];
    return Math.hypot(n.x - n.antesX, n.y - n.antesY) / PASO;
  }

  /** From 0 to 1: how fast hands and feet move relative to the torso. */
  agitacion(): number {
    const { hombroA, ...n } = this.puntos;
    const rapidez = [n.manoA, n.manoB, n.pieA, n.pieB].map((p) =>
      Math.hypot(
        p.x - p.antesX - (hombroA.x - hombroA.antesX),
        p.y - p.antesY - (hombroA.y - hombroA.antesY),
      ) / PASO,
    );
    const media = rapidez.reduce((a, b) => a + b) / rapidez.length;
    return Math.max(0, Math.min(1, (media - 0.35) / 1.2));
  }

  private mover(vientoX: number, vientoY: number): void {
    const freno = Math.exp(-(this.suelto ? AIRE_SUELTO : AIRE) * PASO);
    for (const parte of PARTES) {
      const n = this.puntos[parte];
      let vx = vientoX + (n.x - n.antesX - vientoX) * freno;
      let vy = vientoY + (n.y - n.antesY - vientoY) * freno + GRAVEDAD * PASO * PASO;
      const exceso = Math.hypot(vx, vy) / (TOPE * PASO);
      if (exceso > 1) {
        vx /= exceso;
        vy /= exceso;
      }
      n.antesX = n.x;
      n.antesY = n.y;
      n.x += vx;
      n.y += vy;
    }
  }

  private tirar(antes: Hilo, hilo: Hilo, k: number): void {
    const n = this.puntos[hilo.parte];
    const x = antes.x + (hilo.x - antes.x) * k;
    const y = antes.y + (hilo.y - antes.y) * k;
    const largo = antes.largo + (hilo.largo - antes.largo) * k;
    const d = Math.hypot(n.x - x, n.y - y);
    if (d <= largo) return;
    const parteDelError = ((d - largo) / d) * (PESO[hilo.parte] < 3 ? CEDE : 1);
    n.x -= (n.x - x) * parteDelError;
    n.y -= (n.y - y) * parteDelError;
  }

  private unir(a: Parte, b: Parte, largo: number): void {
    const p = this.puntos[a];
    const q = this.puntos[b];
    const dx = q.x - p.x;
    const dy = q.y - p.y;
    const d = Math.hypot(dx, dy) || 1e-6;
    const ajuste = (d - largo) / d / (1 / PESO[a] + 1 / PESO[b]);
    p.x += (dx * ajuste) / PESO[a];
    p.y += (dy * ajuste) / PESO[a];
    q.x -= (dx * ajuste) / PESO[b];
    q.y -= (dy * ajuste) / PESO[b];
  }

  private pisar(suelo: number): void {
    for (const parte of PARTES) {
      const n = this.puntos[parte];
      if (n.y <= suelo) continue;
      const caida = (n.y - n.antesY) / PASO;
      if (caida > CHOCAR && n.mudo <= 0) {
        n.mudo = ENTRE_GOLPES;
        this.golpes.push({ parte, fuerza: Math.min(1, caida / 1.5) });
      }
      n.y = suelo;
      // Friction: it can drag its feet, but it does not skate.
      n.antesX = n.x - (n.x - n.antesX) * 0.96;
      n.antesY = n.y;
    }
  }
}

function distancia(a: Punto, b: Punto): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}
