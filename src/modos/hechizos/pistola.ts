import type { Mano } from '../../base/manos';

/**
 * Distancia del pulgar a la recta del índice, en palmas. En fotos reales sale entre 0,58 y 0,72
 * con el pulgar levantado, y entre 0,11 y 0,14 con él pegado al índice.
 */
const LEVANTADO = 0.5;
/** Dispara al bajar a esta parte de lo que estaba levantado: vale para cualquier mano. */
const BAJADO = 0.6;
/** Milisegundos apuntando antes de armarse: formar el gesto no dispara. */
const ARMAR = 180;
/** Un fallo de detección más corto que esto no lo desarma. */
const GRACIA = 150;
/** Bajar el pulgar mueve también el índice: se apunta con algo de retraso para que no desvíe. */
const RETRASO = 60;

export interface Punteria {
  /** Punta de los dedos que apuntan, de 0 a 1 respecto a la imagen y sin espejo. */
  x: number;
  y: number;
  /** Dirección en radianes, con la imagen a su proporción real. */
  angulo: number;
  tamano: number;
  /** Con dos dedos el disparo es más grande y lento. */
  doble: boolean;
}

export interface Pistola extends Punteria {
  armada: boolean;
  /** Solo es cierto en la imagen en la que baja el pulgar. */
  dispara: boolean;
}

/** Lee el gesto de una sola mano. `pulgar` es la distancia que mide LEVANTADO. */
export function medirPistola(
  { puntos }: Mano,
  aspecto: number,
): (Punteria & { pulgar: number }) | undefined {
  const x = (i: number) => puntos[i]!.x * aspecto;
  const y = (i: number) => puntos[i]!.y;
  const d = (a: number, b: number) => Math.hypot(x(a) - x(b), y(a) - y(b));
  const tamano = Math.max(d(0, 9), d(5, 17));
  const estirado = (punta: number, nudillo: number) => d(punta, 0) / d(nudillo, 0);
  if (!(tamano > 0)) return;
  if (estirado(8, 6) < 1.15 || estirado(16, 14) > 0.9 || estirado(20, 18) > 0.9) return;

  const doble = estirado(12, 10) > 1.1;
  const angulo = Math.atan2(y(8) - y(5), x(8) - x(5));
  const pulgar =
    Math.abs(Math.cos(angulo) * (y(4) - y(5)) - Math.sin(angulo) * (x(4) - x(5))) / tamano;
  return {
    x: doble ? (puntos[8]!.x + puntos[12]!.x) / 2 : puntos[8]!.x,
    y: doble ? (y(8) + y(12)) / 2 : y(8),
    angulo,
    tamano,
    doble,
    pulgar,
  };
}

interface Estado extends Pistola {
  tiempo: number;
  perdido: number;
  /** Lo más que se ha levantado el pulgar desde el último disparo. */
  maximo: number;
}

/** El pulgar es el gatillo: hay que volver a levantarlo para disparar otra vez. */
export class Pistolas {
  private porMano = new Map<number, Estado>();

  /** Manos que no pueden hacer otro hechizo. */
  ocupada(id: number): boolean {
    return this.porMano.has(id);
  }

  /** `ocupada` dice si una mano ya sostiene otro hechizo. */
  actualizar(
    manos: readonly Mano[],
    aspecto: number,
    dt: number,
    ocupada: (id: number) => boolean = () => false,
  ): readonly Pistola[] {
    for (const [id, p] of this.porMano) {
      p.dispara = false;
      p.perdido += dt;
      if (p.perdido > GRACIA || ocupada(id)) this.porMano.delete(id);
    }
    for (const mano of manos) {
      const gesto = ocupada(mano.id) ? undefined : medirPistola(mano, aspecto);
      if (!gesto) continue;
      const { pulgar, ...punteria } = gesto;
      let p = this.porMano.get(mano.id);
      if (!p) {
        // Señalar sin pulgar es otra cosa: hace falta levantarlo para empezar.
        if (pulgar < LEVANTADO) continue;
        p = { ...punteria, armada: false, dispara: false, tiempo: 0, perdido: 0, maximo: 0 };
        this.porMano.set(mano.id, p);
      }
      p.perdido = 0;
      const avance = 1 - Math.exp(-dt / RETRASO);
      const giro = gesto.angulo - p.angulo;
      p.angulo += Math.atan2(Math.sin(giro), Math.cos(giro)) * avance;
      p.x += (gesto.x - p.x) * avance;
      p.y += (gesto.y - p.y) * avance;
      p.tamano += (gesto.tamano - p.tamano) * avance;

      if (pulgar >= LEVANTADO) {
        p.tiempo += dt;
        p.maximo = Math.max(p.maximo, Math.min(pulgar, 0.75));
        if (p.tiempo >= ARMAR) p.armada = true;
      }
      // Con el gatillo a medias no cambia el tipo de disparo.
      if (pulgar >= LEVANTADO || !p.armada) p.doble = gesto.doble;
      if (p.armada && pulgar < p.maximo * BAJADO) {
        p.dispara = true;
        p.armada = false;
        // El gesto ya está formado: para repetir basta con un instante arriba.
        p.tiempo = ARMAR * 0.7;
        p.maximo = 0;
      }
    }
    return [...this.porMano.values()];
  }
}
