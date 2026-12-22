import type { ManoDetectada, Punto, PuntoMano } from './detector';

export type Lado = 'izquierda' | 'derecha';

export interface ManoSeguida {
  /** No cambia mientras se siga la misma mano, aunque se corrija su lado. */
  readonly id: number;
  lado: Lado;
  puntos: PuntoMano[];
  /** Cuándo se detectó por última vez. */
  visto: number;
}

interface Pista extends ManoSeguida {
  centro: Punto;
  velocidad: Punto;
  /** Media de lo que opina el modelo sobre el lado, de -1 a 1. */
  derecha: number;
}

/** Una mano perdida menos tiempo que esto se considera la misma al volver. */
const MEMORIA = 300;
/** Peso de cada opinión nueva sobre el lado: bajo, para ignorar errores sueltos. */
const PESO_LADO = 0.15;
/** Evidencia contraria necesaria para corregir un lado ya asignado. */
const MARGEN_LADO = 0.5;
/** Lo que cuenta un lado contradictorio al emparejar, en anchos de imagen. */
const COSTE_LADO = 0.1;

/**
 * Da memoria a la detección. MediaPipe entrega las manos sin orden fijo y puede
 * confundir izquierda y derecha si se mueven rápido. Aquí cada mano nueva se
 * empareja con la anterior que mejor explica su posición y su movimiento.
 */
export class Seguimiento {
  private pistas: Pista[] = [];
  private siguienteId = 1;

  /**
   * Devuelve las manos en seguimiento, también las que acaban de perderse.
   * `aspecto` es ancho / alto de la imagen: sin él, lo vertical pesaría de más.
   */
  actualizar(detectadas: ManoDetectada[], ahora: number, aspecto: number): readonly ManoSeguida[] {
    this.pistas = this.pistas.filter((p) => ahora - p.visto <= MEMORIA);
    const manos = detectadas.slice(0, 2);
    const centros = manos.map((m) => centroPalma(m.puntos));

    const coste = (pista: Pista, i: number) => {
      const dt = ahora - pista.visto;
      const c = centros[i]!;
      const distancia = Math.hypot(
        pista.centro.x + pista.velocidad.x * dt - c.x,
        (pista.centro.y + pista.velocidad.y * dt - c.y) / aspecto,
      );
      const contradice = Math.sign(manos[i]!.derecha) === (pista.lado === 'derecha' ? -1 : 1);
      return distancia + (contradice ? COSTE_LADO * Math.abs(manos[i]!.derecha) : 0);
    };

    const parejas = emparejar(this.pistas, manos.length, coste);
    manos.forEach((mano, i) => {
      const pista = parejas[i];
      const centro = centros[i]!;
      if (!pista) {
        this.nueva(mano, centro, ahora);
        return;
      }
      const dt = Math.max(1, ahora - pista.visto);
      pista.velocidad = { x: (centro.x - pista.centro.x) / dt, y: (centro.y - pista.centro.y) / dt };
      pista.centro = centro;
      pista.puntos = mano.puntos;
      pista.visto = ahora;
      pista.derecha += (mano.derecha - pista.derecha) * PESO_LADO;
    });
    this.corregirLados();
    return this.pistas;
  }

  private nueva(mano: ManoDetectada, centro: Punto, ahora: number): void {
    let lado: Lado = mano.derecha >= 0 ? 'derecha' : 'izquierda';
    if (this.pistas.some((p) => p.lado === lado)) lado = contrario(lado);
    this.pistas.push({
      id: this.siguienteId++,
      lado,
      centro,
      puntos: mano.puntos,
      derecha: mano.derecha,
      velocidad: { x: 0, y: 0 },
      visto: ahora,
    });
  }

  /** Si el modelo contradice el lado de forma sostenida, el error es nuestro. */
  private corregirLados(): void {
    const evidencia = this.pistas.reduce(
      (suma, p) => suma + (p.lado === 'derecha' ? p.derecha : -p.derecha),
      0,
    );
    if (this.pistas.length > 0 && evidencia / this.pistas.length < -MARGEN_LADO) {
      for (const p of this.pistas) p.lado = contrario(p.lado);
    }
  }
}

function contrario(lado: Lado): Lado {
  return lado === 'derecha' ? 'izquierda' : 'derecha';
}

/** La palma tiembla y se deforma menos que los dedos. */
function centroPalma(puntos: Punto[]): Punto {
  const palma = [0, 5, 9, 13, 17].map((i) => puntos[i]!);
  return {
    x: palma.reduce((s, p) => s + p.x, 0) / palma.length,
    y: palma.reduce((s, p) => s + p.y, 0) / palma.length,
  };
}

/** Con dos manos solo hay dos repartos posibles: se prueban ambos y gana el más barato. */
function emparejar(
  pistas: Pista[],
  manos: number,
  coste: (pista: Pista, mano: number) => number,
): (Pista | undefined)[] {
  const [a, b] = pistas;
  if (!a || manos === 0) return [];
  if (!b) {
    if (manos === 1) return [a];
    return coste(a, 0) <= coste(a, 1) ? [a, undefined] : [undefined, a];
  }
  if (manos === 1) return coste(a, 0) <= coste(b, 0) ? [a] : [b];
  return coste(a, 0) + coste(b, 1) <= coste(a, 1) + coste(b, 0) ? [a, b] : [b, a];
}
