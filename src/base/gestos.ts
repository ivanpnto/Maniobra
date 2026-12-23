import type { Punto } from './detector';

const CERRAR = 0.28;
const ABRIR = 0.42;

/** Gap between thumb and index in palm sizes: it does not depend on the distance to the camera. */
export function aperturaPellizco(puntos: Punto[], aspecto: number): number {
  const d = (a: number, b: number) =>
    Math.hypot((puntos[a]!.x - puntos[b]!.x) * aspecto, puntos[a]!.y - puntos[b]!.y);
  // The larger of two measurements is used because turning the hand shortens one of them.
  const palma = Math.max(d(0, 9), d(5, 17));
  return palma > 0 ? d(4, 8) / palma : Infinity;
}

/** Two different thresholds keep the pinch from flickering at the limit. */
export function pellizca(antes: boolean, apertura: number): boolean {
  return antes ? apertura < ABRIR : apertura < CERRAR;
}
