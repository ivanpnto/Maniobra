import type { Punto } from './cuerpo';
import type { MarionetaVisible } from './marionetas';

export interface Palmada extends Punto {
  /** From 0, just clapped, to 1, faded. */
  edad: number;
}

/**
 * Wrist to wrist, in image heights: the fingers touch at this distance, and at the other one they
 * can clap again. Far apart, so that swinging does not count as another clap.
 */
const TOCAR = 0.065;
const SEPARAR = 0.15;
const DURA = 480;

/** When two puppets high-five. */
export class Palmadas {
  private juntas = false;
  private vivas: Palmada[] = [];
  /** Those of the last update. */
  nuevas: Palmada[] = [];

  actualizar([una, otra]: readonly MarionetaVisible[], dt: number): readonly Palmada[] {
    this.nuevas = [];
    for (const p of this.vivas) p.edad += dt / DURA;
    this.vivas = this.vivas.filter((p) => p.edad < 1);
    if (!una || !otra || una.suelta || otra.suelta) {
      this.juntas = false;
      return this.vivas;
    }
    let cerca = Infinity;
    let lugar: Punto = { x: 0, y: 0 };
    for (const a of [una.puntos.manoA, una.puntos.manoB]) {
      for (const b of [otra.puntos.manoA, otra.puntos.manoB]) {
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        if (d >= cerca) continue;
        cerca = d;
        lugar = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      }
    }
    if (cerca > SEPARAR) this.juntas = false;
    if (cerca < TOCAR && !this.juntas) {
      this.juntas = true;
      this.nuevas = [{ ...lugar, edad: 0 }];
      this.vivas.push(...this.nuevas);
    }
    return this.vivas;
  }
}

/** Comic star that opens and hollows out, with sparks around it. */
export function dibujarPalmada(ctx: CanvasRenderingContext2D, { x, y, edad }: Palmada): void {
  const abre = 1 - (1 - edad) ** 3;
  const radio = 0.035 + 0.075 * abre;
  ctx.save();
  ctx.translate(x, y);
  ctx.globalAlpha = Math.min(1, (1 - edad) * 2);
  ctx.lineJoin = 'round';
  ctx.beginPath();
  for (let i = 0; i < 20; i++) {
    const angulo = (i / 20) * Math.PI * 2 + 0.2;
    const r = i % 2 ? radio * 0.55 : radio;
    ctx.lineTo(Math.cos(angulo) * r, Math.sin(angulo) * r);
  }
  ctx.closePath();
  ctx.arc(0, 0, radio * 0.8 * edad, 0, Math.PI * 2, true);
  ctx.strokeStyle = '#1d1718';
  ctx.lineWidth = 0.008;
  ctx.stroke();
  ctx.fillStyle = '#ffd23f';
  ctx.fill();
  const colores = ['#e0355f', '#1d9a8a', '#fff', '#f07f2e'];
  for (let i = 0; i < 8; i++) {
    const angulo = (i / 8) * Math.PI * 2;
    const lejos = 0.05 + 0.13 * abre;
    ctx.beginPath();
    ctx.arc(Math.cos(angulo) * lejos, Math.sin(angulo) * lejos, 0.009 * (1 - edad), 0, Math.PI * 2);
    ctx.fillStyle = colores[i % colores.length]!;
    ctx.fill();
  }
  ctx.restore();
}
