import { CONEXIONES, type Mano } from './detector';

const COLORES = ['#7fd6ff', '#ffc46b'];

export function dibujarManos(lienzo: HTMLCanvasElement, manos: Mano[]): void {
  const ctx = lienzo.getContext('2d')!;
  const { width: ancho, height: alto } = lienzo;
  ctx.clearRect(0, 0, ancho, alto);
  ctx.lineWidth = ancho / 320;

  manos.forEach(({ puntos }, i) => {
    ctx.strokeStyle = ctx.fillStyle = COLORES[i % COLORES.length]!;
    ctx.beginPath();
    for (const { start, end } of CONEXIONES) {
      const a = puntos[start]!;
      const b = puntos[end]!;
      ctx.moveTo(a.x * ancho, a.y * alto);
      ctx.lineTo(b.x * ancho, b.y * alto);
    }
    ctx.stroke();
    for (const { x, y } of puntos) {
      ctx.beginPath();
      ctx.arc(x * ancho, y * alto, ancho / 200, 0, Math.PI * 2);
      ctx.fill();
    }
  });
}
