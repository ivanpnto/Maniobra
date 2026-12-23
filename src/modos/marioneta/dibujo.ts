import type { Parte, Punto } from './cuerpo';
import type { MarionetaVisible } from './marionetas';

const TINTA = '#17141a';
const COLORES = ['#ffb14a', '#5bc8ff'];
const MIEMBROS: Parte[][] = [
  ['hombroB', 'codoB', 'manoB'],
  ['caderaB', 'rodillaB', 'pieB'],
  ['caderaA', 'rodillaA', 'pieA'],
  ['hombroA', 'codoA', 'manoA'],
];

/** Muñeco de palos para probar el movimiento. Se dibuja en altos de imagen. */
export function dibujarMarioneta(ctx: CanvasRenderingContext2D, m: MarionetaVisible): void {
  const { puntos: p } = m;
  const color = COLORES[m.id % COLORES.length]!;
  ctx.save();
  ctx.globalAlpha = m.opacidad;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const { desde, hasta, comba } of m.hilos) {
    ctx.beginPath();
    ctx.moveTo(desde.x, desde.y);
    const x = (desde.x + hasta.x) / 2;
    ctx.quadraticCurveTo(x, (desde.y + hasta.y) / 2 + comba, hasta.x, hasta.y);
    ctx.strokeStyle = '#0008';
    ctx.lineWidth = 0.005;
    ctx.stroke();
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 0.0022;
    ctx.stroke();
  }
  // Dos pasadas: el contorno de todas las piezas queda por detrás.
  for (const [tono, borde] of [[TINTA, 0.007], [color, 0]] as const) {
    ctx.strokeStyle = tono;
    ctx.fillStyle = tono;
    for (const miembro of MIEMBROS) linea(ctx, miembro.map((parte) => p[parte]), 0.016 + borde);
    linea(ctx, [p.hombroA, p.hombroB, p.caderaB, p.caderaA, p.hombroA], 0.016 + borde);
    ctx.beginPath();
    ctx.arc(p.cabeza.x, p.cabeza.y, 0.04 + borde / 2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function linea(ctx: CanvasRenderingContext2D, puntos: Punto[], grosor: number): void {
  ctx.beginPath();
  for (const { x, y } of puntos) ctx.lineTo(x, y);
  ctx.lineWidth = grosor;
  ctx.stroke();
}
