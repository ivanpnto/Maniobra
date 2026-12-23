import type { ManoDetectada, Punto, PuntoMano } from './detector';

export type Lado = 'izquierda' | 'derecha';

export interface ManoSeguida {
  /** Does not change while the same hand is tracked, even if its side is corrected. */
  readonly id: number;
  lado: Lado;
  puntos: PuntoMano[];
  /** When it was last detected. */
  visto: number;
}

interface Pista extends ManoSeguida {
  centro: Punto;
  velocidad: Punto;
  /** Average of the model's opinion about the side, from -1 to 1. */
  derecha: number;
}

/** A hand lost for less than this is considered the same one when it returns. */
const MEMORIA = 300;
/** Weight of each new opinion about the side: low, to ignore isolated errors. */
const PESO_LADO = 0.15;
/** Contrary evidence needed to correct a side already assigned. */
const MARGEN_LADO = 0.5;
/** Cost of a contradictory side when matching, in image widths. */
const COSTE_LADO = 0.1;

/**
 * Gives detection a memory. MediaPipe returns the hands in no fixed order and can
 * confuse left and right when they move fast. Here each new hand is matched with
 * the previous one that best explains its position and movement.
 */
export class Seguimiento {
  private pistas: Pista[] = [];
  private siguienteId = 1;

  /**
   * Returns the tracked hands, including those that have just been lost.
   * `aspecto` is the image's width / height: without it, the vertical axis would weigh too much.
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

  /** If the model keeps contradicting the side, the mistake is ours. */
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

/** The palm shakes and deforms less than the fingers. */
function centroPalma(puntos: Punto[]): Punto {
  const palma = [0, 5, 9, 13, 17].map((i) => puntos[i]!);
  return {
    x: palma.reduce((s, p) => s + p.x, 0) / palma.length,
    y: palma.reduce((s, p) => s + p.y, 0) / palma.length,
  };
}

/** With two hands there are only two possible pairings: try both and keep the cheapest. */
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
