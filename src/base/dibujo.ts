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
 * Oscurece la cámara salvo alrededor de las manos, que parecen iluminar la habitación.
 * Es una capa aparte, por debajo de los botones, y basta con pintarla muy pequeña:
 * solo tiene degradados suaves, así que ampliarla no se nota y apenas cuesta.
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

/** Pinta las manos por encima de los botones, recortadas del vídeo y con su borde de color. */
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

  // 1. Silueta aproximada, 2. relleno con el vídeo, 3. borde por detrás.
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
