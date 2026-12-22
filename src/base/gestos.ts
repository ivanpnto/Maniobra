import type { Punto } from './detector';

const CERRAR = 0.28;
const ABRIR = 0.42;

/** Separación entre pulgar e índice en tamaños de palma: no depende de la distancia a la cámara. */
export function aperturaPellizco(puntos: Punto[], aspecto: number): number {
  const d = (a: number, b: number) =>
    Math.hypot((puntos[a]!.x - puntos[b]!.x) * aspecto, puntos[a]!.y - puntos[b]!.y);
  // Se toma la mayor de dos medidas porque, al girar la mano, una de ellas se acorta.
  const palma = Math.max(d(0, 9), d(5, 17));
  return palma > 0 ? d(4, 8) / palma : Infinity;
}

/** Dos umbrales distintos evitan que el pellizco parpadee en el límite. */
export function pellizca(antes: boolean, apertura: number): boolean {
  return antes ? apertura < ABRIR : apertura < CERRAR;
}
