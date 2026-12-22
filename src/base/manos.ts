import type { ManoDetectada, Punto } from './detector';
import { aperturaPellizco, pellizca } from './gestos';
import { aVentana, suavizar, type Medidas } from './puntero';
import { Seguimiento, type Lado } from './seguimiento';

/** Lo que reciben el menú y los modos. */
export interface Mano {
  readonly id: number;
  readonly lado: Lado;
  /** Los 21 puntos, de 0 a 1 respecto a la imagen y sin espejo. */
  readonly puntos: Punto[];
  /** Punta del índice en píxeles de la ventana, ya suavizada. */
  readonly cursor: Punto;
  readonly pellizco: boolean;
  /** Solo es cierto en la imagen en la que se cierra el pellizco. */
  readonly acabaDePellizcar: boolean;
}

type Estado = { -readonly [K in keyof Mano]: Mano[K] } & { destino: Punto };

/** Un fallo de detección más corto que esto no suelta lo que la mano tenga agarrado. */
const GRACIA = 150;

export class Manos {
  private readonly seguimiento = new Seguimiento();
  private estados: Estado[] = [];

  /** Con cada imagen nueva de la cámara. */
  detectadas(manos: ManoDetectada[], ahora: number, imagen: Medidas, ventana: Medidas): void {
    const aspecto = imagen.ancho / imagen.alto;
    this.estados = this.seguimiento
      .actualizar(manos, ahora, aspecto)
      .filter((m) => ahora - m.visto <= GRACIA)
      .map(({ id, lado, puntos }) => {
        const antes = this.estados.find((e) => e.id === id);
        const destino = aVentana(puntos[8]!, imagen, ventana);
        const pellizco = pellizca(antes?.pellizco ?? false, aperturaPellizco(puntos, aspecto));
        return {
          id,
          lado,
          puntos,
          destino,
          cursor: antes?.cursor ?? destino,
          pellizco,
          // Una mano que aparece ya cerrada no ha elegido nada.
          acabaDePellizcar: antes !== undefined && pellizco && !antes.pellizco,
        };
      });
  }

  /** Con cada imagen de pantalla. */
  avanzar(dt: number, altoVentana: number): readonly Mano[] {
    for (const m of this.estados) m.cursor = suavizar(m.cursor, m.destino, dt, altoVentana);
    return this.estados;
  }

  /** Tras repartir las manos: cada pellizco nuevo se entrega una sola vez. */
  consumir(): void {
    for (const m of this.estados) m.acabaDePellizcar = false;
  }
}
