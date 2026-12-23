import type { Punto } from './detector';
import type { Mano } from './manos';

export const COLORES = { izquierda: '#59c9ff', derecha: '#ffb14a' } as const;

const DEDOS = [
  [1, 2, 3, 4],
  [5, 6, 7, 8],
  [9, 10, 11, 12],
  [13, 14, 15, 16],
  [17, 18, 19, 20],
];
const PALMA = [0, 1, 5, 9, 13, 17];

/**
 * Darkens the camera except around the hands, which seem to light up the room.
 * It is a separate layer below the buttons, and painting it very small is enough:
 * it only has soft gradients, so enlarging it is not noticeable and costs almost nothing.
 */
export function dibujarSombra(ctx: CanvasRenderingContext2D, manos: readonly Mano[]): void {
  const { width: ancho, height: alto } = ctx.canvas;
  ctx.globalCompositeOperation = 'source-over';
  ctx.clearRect(0, 0, ancho, alto);
  ctx.fillStyle = '#0b0b0ce0';
  ctx.fillRect(0, 0, ancho, alto);
  ctx.globalCompositeOperation = 'destination-out';
  for (const { puntos } of manos) {
    const x = puntos[9]!.x * ancho;
    const y = puntos[9]!.y * alto;
    const luz = ctx.createRadialGradient(x, y, 0, x, y, alto * 0.45);
    luz.addColorStop(0, '#000000a6');
    luz.addColorStop(1, '#00000000');
    ctx.fillStyle = luz;
    ctx.fillRect(0, 0, ancho, alto);
  }
}

/** Paints the hands over the buttons, cut out from the video and with their colored outline. */
export function resaltarManos(
  ctx: CanvasRenderingContext2D,
  video: HTMLVideoElement,
  manos: readonly Mano[],
): void {
  const { width: ancho, height: alto } = ctx.canvas;
  ctx.globalCompositeOperation = 'source-over';
  ctx.clearRect(0, 0, ancho, alto);
  if (manos.length === 0) return;
  ctx.lineCap = ctx.lineJoin = 'round';

  // 1. Approximate silhouette, 2. fill with the video, 3. outline behind.
  for (const mano of manos) silueta(ctx, mano, '#fff', 0);
  ctx.globalCompositeOperation = 'source-in';
  ctx.drawImage(video, 0, 0, ancho, alto);
  ctx.globalCompositeOperation = 'destination-over';
  for (const mano of manos) silueta(ctx, mano, COLORES[mano.lado], ancho / 160);
}

function silueta(ctx: CanvasRenderingContext2D, mano: Mano, color: string, borde: number): void {
  const { width: ancho, height: alto } = ctx.canvas;
  const px = (i: number): Punto => ({ x: mano.puntos[i]!.x * ancho, y: mano.puntos[i]!.y * alto });
  const largo = (a: Punto, b: Punto) => Math.hypot(a.x - b.x, a.y - b.y);
  const grosor = Math.max(largo(px(0), px(9)), largo(px(5), px(17))) * 0.27;

  const trazo = (indices: number[]) => {
    ctx.beginPath();
    for (const i of indices) {
      const p = px(i);
      ctx.lineTo(p.x, p.y);
    }
  };
  ctx.fillStyle = ctx.strokeStyle = color;
  ctx.lineWidth = grosor + borde * 2;
  trazo(PALMA);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  for (const dedo of DEDOS) {
    trazo(dedo);
    ctx.stroke();
  }
}
