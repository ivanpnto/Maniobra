import type { ManoDetectada, Punto, PuntoMano } from './detector';
import { aperturaPellizco, pellizca } from './gestos';
import { aVentana, suavizar, type Medidas } from './puntero';
import { Seguimiento, type Lado } from './seguimiento';

/** What the menu and the modes receive. */
export interface Mano {
  readonly id: number;
  readonly lado: Lado;
  /** The 21 points, from 0 to 1 relative to the image and not mirrored. */
  readonly puntos: PuntoMano[];
  /** Index fingertip in window pixels, already smoothed. */
  readonly cursor: Punto;
  /** Midpoint between thumb and index. For dragging: it barely moves when the fingers open. */
  readonly agarre: Punto;
  readonly pellizco: boolean;
  /** Only true in the frame in which the pinch closes. */
  readonly acabaDePellizcar: boolean;
}

type Estado = { -readonly [K in keyof Mano]: Mano[K] } & {
  destino: Punto;
  destinoAgarre: Punto;
};

/** A detection failure shorter than this does not release what the hand is holding. */
const GRACIA = 150;

export class Manos {
  private readonly seguimiento = new Seguimiento();
  private estados: Estado[] = [];

  /** On every new camera image. */
  detectadas(manos: ManoDetectada[], ahora: number, imagen: Medidas, ventana: Medidas): void {
    const aspecto = imagen.ancho / imagen.alto;
    this.estados = this.seguimiento
      .actualizar(manos, ahora, aspecto)
      .filter((m) => ahora - m.visto <= GRACIA)
      .map(({ id, lado, puntos }) => {
        const antes = this.estados.find((e) => e.id === id);
        const destino = aVentana(puntos[8]!, imagen, ventana);
        const pulgar = aVentana(puntos[4]!, imagen, ventana);
        const destinoAgarre = { x: (destino.x + pulgar.x) / 2, y: (destino.y + pulgar.y) / 2 };
        const pellizco = pellizca(antes?.pellizco ?? false, aperturaPellizco(puntos, aspecto));
        return {
          id,
          lado,
          puntos,
          destino,
          destinoAgarre,
          cursor: antes?.cursor ?? destino,
          agarre: antes?.agarre ?? destinoAgarre,
          pellizco,
          // A hand that appears already closed has not chosen anything.
          acabaDePellizcar: antes !== undefined && pellizco && !antes.pellizco,
        };
      });
  }

  /** On every screen frame. */
  avanzar(dt: number, altoVentana: number): readonly Mano[] {
    for (const m of this.estados) {
      m.cursor = suavizar(m.cursor, m.destino, dt, altoVentana);
      m.agarre = suavizar(m.agarre, m.destinoAgarre, dt, altoVentana);
    }
    return this.estados;
  }

  /** After handing out the hands: each new pinch is delivered only once. */
  consumir(): void {
    for (const m of this.estados) m.acabaDePellizcar = false;
  }
}
