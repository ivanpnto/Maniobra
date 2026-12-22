import type { BalaVisible, EscudoVisible, ImpactoVisible } from './luz';
import type { Punteria } from './pistola';

/** Medidas en altos de imagen: así un disparo en diagonal va igual de rápido. */
const RAPIDA = { velocidad: 1.7, radio: 0.28, estela: 0.38, rebotes: 5, vida: 3500 };
const PESADA = { velocidad: 0.85, radio: 0.55, estela: 0.4, rebotes: 7, vida: 6500 };
/** Lo que tarda en apagarse al agotar rebotes o vida. */
const APAGAR = 350;
const ESTELA_SUELTA = 180;
const IMPACTO = 420;
/** Tamaño del chispazo, en radios de bala. */
const IMPACTO_RADIO = 3.2;
/** Más balas a la vez no se distinguen y cuestan. */
const MAXIMO = 12;
/** Avance máximo entre comprobaciones, para no atravesar un escudo con la web a tirones. */
const PASO = 0.02;

/** Parte de la imagen que se ve en la ventana, de 0 a 1. */
export interface Limites {
  izquierda: number;
  derecha: number;
  arriba: number;
  abajo: number;
}

export interface Golpe {
  id: number;
  /** De dónde llega, en radianes desde el centro del escudo. */
  angulo: number;
  fuerza: number;
}

interface Bala {
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Tamaño de la mano que dispara, para que el disparo guarde proporción con ella. */
  escala: number;
  tipo: typeof RAPIDA;
  vida: number;
  rebotes: number;
  /** Recorrido desde el último rebote: la estela no dobla la esquina. */
  tramo: number;
  /** Escudos que la contienen: quien dispara desde dentro no choca con el suyo. */
  dentro: Set<number>;
}

interface Breve<T> {
  visible: T;
  resta: number;
  total: number;
}

/**
 * Las balas y sus choques. Por dentro, x e y se miden en altos de imagen para que las distancias
 * sean reales; `aspecto` las convierte al entrar y al salir.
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

  /** Mueve las balas y devuelve los golpes que han recibido los escudos. */
  actualizar(
    escudos: readonly EscudoVisible[],
    limites: Limites,
    aspecto: number,
    dt: number,
  ): readonly Golpe[] {
    this.estelas = gastar(this.estelas, dt);
    this.choques = gastar(this.choques, dt);
    // A medio desplegar, el escudo todavía no para nada.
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

  private bordes(b: Bala, limites: Limites, aspecto: number): void {
    const x = Math.min(limites.derecha * aspecto, Math.max(limites.izquierda * aspecto, b.x));
    const y = Math.min(limites.abajo, Math.max(limites.arriba, b.y));
    const nx = Math.sign(x - b.x);
    const ny = Math.sign(y - b.y);
    b.x = x;
    b.y = y;
    // Cada eje por separado: en una esquina vuelve por donde vino.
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
    // Si el escudo alcanza a una bala que ya se aleja, la empuja sin cambiarle el rumbo.
    if (!this.rebotar(b, nx, ny, aspecto)) return;
    return { id: e.id, angulo: Math.atan2(ny, nx), fuerza: b.tipo === PESADA ? 1 : 0.6 };
  }

  /** Refleja la bala en una superficie de normal (nx, ny). Falso si ya se alejaba de ella. */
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

/** La bala con su estela, que nace en el último rebote y no dobla la esquina. */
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
