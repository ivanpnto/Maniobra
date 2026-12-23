import type { Zona } from '../../base/puntero';
import type { BalaVisible, EscudoVisible, ImpactoVisible } from './luz';
import type { Punteria } from './pistola';

/** Measured in image heights: a diagonal shot is thus just as fast. */
const RAPIDA = { velocidad: 1.7, radio: 0.28, estela: 0.38, rebotes: 5, vida: 3500 };
const PESADA = { velocidad: 0.85, radio: 0.55, estela: 0.4, rebotes: 7, vida: 6500 };
/** How long it takes to fade once out of bounces or life. */
const APAGAR = 350;
const ESTELA_SUELTA = 180;
const IMPACTO = 420;
/** Spark size, in bullet radii. */
const IMPACTO_RADIO = 3.2;
/** More bullets at once cannot be told apart, and they cost. */
const MAXIMO = 12;
/** Maximum advance between checks, so as not to go through a shield when the app stutters. */
const PASO = 0.02;

export interface Golpe {
  id: number;
  /** Where it comes from, in radians from the center of the shield. */
  angulo: number;
  fuerza: number;
}

interface Bala {
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Size of the shooting hand, so that the shot stays in proportion to it. */
  escala: number;
  tipo: typeof RAPIDA;
  vida: number;
  rebotes: number;
  /** Distance since the last bounce: the trail does not turn the corner. */
  tramo: number;
  /** Shields that contain it: shooting from inside does not hit your own. */
  dentro: Set<number>;
}

interface Breve<T> {
  visible: T;
  resta: number;
  total: number;
}

/**
 * Bullets and their collisions. Internally, x and y are measured in image heights so that
 * distances are real; `aspecto` converts them on the way in and out.
 */
export class Balas {
  private balas: Bala[] = [];
  private estelas: Breve<BalaVisible>[] = [];
  private choques: Breve<ImpactoVisible>[] = [];

  disparar(p: Punteria, escudos: readonly EscudoVisible[], aspecto: number): void {
    const tipo = p.doble ? PESADA : RAPIDA;
    const x = p.x * aspecto;
    const y = p.y;
    this.balas.push({
      x,
      y,
      vx: Math.cos(p.angulo) * tipo.velocidad,
      vy: Math.sin(p.angulo) * tipo.velocidad,
      escala: p.tamano,
      tipo,
      vida: tipo.vida,
      rebotes: tipo.rebotes,
      tramo: 0,
      dentro: new Set(
        escudos.filter((e) => Math.hypot(x - e.x * aspecto, y - e.y) < e.radio).map((e) => e.id),
      ),
    });
    if (this.balas.length > MAXIMO) this.balas.shift();
    this.chocar(x, y, p.tamano * tipo.radio * IMPACTO_RADIO, aspecto);
  }

  /** Moves the bullets and returns the hits taken by the shields. */
  actualizar(
    escudos: readonly EscudoVisible[],
    limites: Zona,
    aspecto: number,
    dt: number,
  ): readonly Golpe[] {
    this.estelas = gastar(this.estelas, dt);
    this.choques = gastar(this.choques, dt);
    // Half deployed, the shield does not stop anything yet.
    const firmes = escudos.filter((e) => e.fuerza > 0.6);
    const golpes: Golpe[] = [];
    for (const b of this.balas) {
      b.vida -= dt;
      const pasos = Math.max(1, Math.ceil((b.tipo.velocidad * dt) / 1000 / PASO));
      const segundos = dt / 1000 / pasos;
      for (let i = 0; i < pasos; i++) {
        b.x += b.vx * segundos;
        b.y += b.vy * segundos;
        b.tramo += b.tipo.velocidad * segundos;
        this.bordes(b, limites, aspecto);
        for (const e of firmes) {
          const golpe = this.escudo(b, e, aspecto);
          if (golpe) golpes.push(golpe);
        }
      }
    }
    this.balas = this.balas.filter((b) => b.vida > 0);
    return golpes;
  }

  visibles(aspecto: number): readonly BalaVisible[] {
    return [...this.estelas.map((e) => e.visible), ...this.balas.map((b) => pintar(b, aspecto))];
  }

  get impactos(): readonly ImpactoVisible[] {
    return this.choques.map((c) => c.visible);
  }

  private bordes(b: Bala, limites: Zona, aspecto: number): void {
    const x = Math.min(limites.derecha * aspecto, Math.max(limites.izquierda * aspecto, b.x));
    const y = Math.min(limites.abajo, Math.max(limites.arriba, b.y));
    const nx = Math.sign(x - b.x);
    const ny = Math.sign(y - b.y);
    b.x = x;
    b.y = y;
    // Each axis separately: in a corner it goes back the way it came.
    if (nx) this.rebotar(b, nx, 0, aspecto);
    if (ny) this.rebotar(b, 0, ny, aspecto);
  }

  private escudo(b: Bala, e: EscudoVisible, aspecto: number): Golpe | undefined {
    const dx = b.x - e.x * aspecto;
    const dy = b.y - e.y;
    const distancia = Math.hypot(dx, dy);
    if (distancia >= e.radio) {
      b.dentro.delete(e.id);
      return;
    }
    if (b.dentro.has(e.id) || distancia === 0) return;
    const nx = dx / distancia;
    const ny = dy / distancia;
    b.x = e.x * aspecto + nx * e.radio;
    b.y = e.y + ny * e.radio;
    // If the shield reaches a bullet already moving away, it pushes it without changing its course.
    if (!this.rebotar(b, nx, ny, aspecto)) return;
    return { id: e.id, angulo: Math.atan2(ny, nx), fuerza: b.tipo === PESADA ? 1 : 0.6 };
  }

  /** Reflects the bullet on a surface with normal (nx, ny). False if it was already leaving it. */
  private rebotar(b: Bala, nx: number, ny: number, aspecto: number): boolean {
    const contra = b.vx * nx + b.vy * ny;
    if (contra >= 0) return false;
    const visible = { ...pintar(b, aspecto), cabeza: false };
    this.estelas.push({ visible, resta: ESTELA_SUELTA, total: ESTELA_SUELTA });
    this.chocar(b.x, b.y, b.escala * b.tipo.radio * IMPACTO_RADIO, aspecto);
    b.vx -= 2 * contra * nx;
    b.vy -= 2 * contra * ny;
    b.tramo = 0;
    if (b.rebotes-- <= 0) b.vida = Math.min(b.vida, APAGAR);
    return true;
  }

  private chocar(x: number, y: number, radio: number, aspecto: number): void {
    this.choques.push({
      visible: { x: x / aspecto, y, radio, fuerza: 1, semilla: (x * 37 + y * 91) % 10 },
      resta: IMPACTO,
      total: IMPACTO,
    });
  }
}

/** The bullet with its trail, which starts at the last bounce and does not turn the corner. */
function pintar(b: Bala, aspecto: number): BalaVisible {
  const cola = Math.min(b.tramo, b.tipo.estela) / b.tipo.velocidad;
  return {
    a: { x: (b.x - b.vx * cola) / aspecto, y: b.y - b.vy * cola },
    b: { x: b.x / aspecto, y: b.y },
    grosor: b.escala * b.tipo.radio,
    fuerza: Math.min(1, b.vida / APAGAR),
    cabeza: true,
  };
}

function gastar<T extends { fuerza: number }>(lista: Breve<T>[], dt: number): Breve<T>[] {
  return lista
    .map((v) => {
      const resta = v.resta - dt;
      return { ...v, resta, visible: { ...v.visible, fuerza: resta / v.total } };
    })
    .filter((v) => v.resta > 0);
}
