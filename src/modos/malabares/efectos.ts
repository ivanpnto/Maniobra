import { COLORES } from './dibujo';

interface Punto {
  x: number;
  y: number;
}

/** A loose piece: a splash drop or a confetti paper. */
interface Pieza extends Punto {
  vx: number;
  vy: number;
  giro: number;
  vueltas: number;
  tamano: number;
  color: string;
  papel: boolean;
  resta: number;
}

interface Estallido extends Punto {
  radio: number;
  edad: number;
}

interface Cartel extends Punto {
  texto: string;
  tamano: number;
  color: string;
  edad: number;
  dura: number;
}

const TINTA = '#17141a';
const ESTALLIDO = 260;
const VIDA_PIEZA = 2600;
const css = ([r, g, b]: readonly [number, number, number]) =>
  `rgb(${r * 255} ${g * 255} ${b * 255})`;

/**
 * The comic decorations, on top of the camera. It works in window pixels, already mirrored:
 * otherwise the texts would come out reversed. When there is nothing to paint, it costs nothing.
 */
export class Efectos {
  private readonly ctx: CanvasRenderingContext2D;
  private estallidos: Estallido[] = [];
  private piezas: Pieza[] = [];
  private carteles: Cartel[] = [];
  private limpio = true;

  /** With `calma` no pieces fly: it is for people who ask their system for less motion. */
  constructor(
    private readonly lienzo: HTMLCanvasElement,
    private readonly calma: boolean,
  ) {
    this.ctx = lienzo.getContext('2d')!;
  }

  /** Lines around the ball just caught, without covering it. */
  coger(p: Punto, radio: number): void {
    this.estallidos.push({ ...p, radio, edad: 0 });
  }

  /** Splash at the bottom edge, in the color of the ball. */
  caer(p: Punto, radio: number, pelota: number, conTexto: boolean): void {
    if (!this.calma) {
      for (let i = 0; i < 12; i++) {
        const angulo = -Math.PI * (0.12 + 0.76 * ((i + Math.random()) / 12));
        const fuerza = radio * (9 + Math.random() * 11);
        this.soltar({
          ...p,
          vx: Math.cos(angulo) * fuerza,
          vy: Math.sin(angulo) * fuerza * 1.4,
          tamano: radio * (0.14 + Math.random() * 0.24),
          color: css(COLORES[pelota % COLORES.length]!),
          papel: false,
        });
      }
    }
    if (!conTexto) return;
    // Near an edge, the text would go outside the window.
    const margen = radio * 5;
    const x = Math.max(margen, Math.min(innerWidth - margen, p.x));
    this.cartel('¡PLOF!', { x, y: p.y - radio * 3.6 }, radio * 1.9, '#fff', 1000);
  }

  entrar(p: Punto, radio: number, pelota: number, cuantas: number): void {
    const color = css(COLORES[pelota % COLORES.length]!);
    this.cartel(`¡${cuantas} pelotas!`, { x: p.x, y: p.y - radio * 2.6 }, radio * 1.3, color, 1500);
  }

  /** Two confetti cannons, one per corner. */
  celebrar(): void {
    this.cartel('¡RÉCORD!', { x: innerWidth / 2, y: innerHeight * 0.36 }, innerHeight * 0.14, '#ffc729', 2000);
    if (this.calma) return;
    const colores = [...COLORES.map(css), '#fff', '#4fc07a'];
    for (let i = 0; i < 90; i++) {
      const izquierda = i % 2 === 0;
      const angulo = -Math.PI * (0.2 + Math.random() * 0.24);
      const fuerza = innerHeight * (0.9 + Math.random() * 1.1);
      this.soltar({
        x: izquierda ? 0 : innerWidth,
        y: innerHeight * 0.95,
        vx: Math.cos(angulo) * fuerza * (izquierda ? 1 : -1),
        vy: Math.sin(angulo) * fuerza,
        tamano: innerHeight * (0.009 + Math.random() * 0.009),
        color: colores[i % colores.length]!,
        papel: true,
      });
    }
  }

  actualizar(dt: number): void {
    const s = dt / 1000;
    for (const p of this.piezas) {
      // Air slows the paper down; the drops simply fall.
      if (p.papel) {
        const freno = Math.exp(-1.6 * s);
        p.vx *= freno;
        p.vy *= freno;
      }
      p.vy += innerHeight * (p.papel ? 0.9 : 2.2) * s;
      p.x += p.vx * s;
      p.y += p.vy * s;
      p.giro += p.vueltas * s;
      p.resta -= dt;
    }
    this.piezas = this.piezas.filter((p) => p.resta > 0 && p.y < innerHeight + 40);
    this.estallidos = envejecer(this.estallidos, dt, () => ESTALLIDO);
    this.carteles = envejecer(this.carteles, dt, (c) => c.dura);
  }

  dibujar(): void {
    const { ctx, lienzo } = this;
    const vacio = !this.piezas.length && !this.estallidos.length && !this.carteles.length;
    if (vacio && this.limpio) return;
    this.limpio = vacio;
    // More than 2 pixels per point is not noticeable and costs twice as much.
    const escala = Math.min(devicePixelRatio, 2);
    const ancho = Math.round(innerWidth * escala);
    const alto = Math.round(innerHeight * escala);
    if (lienzo.width !== ancho || lienzo.height !== alto) {
      lienzo.width = ancho;
      lienzo.height = alto;
    }
    ctx.setTransform(escala, 0, 0, escala, 0, 0);
    ctx.clearRect(0, 0, innerWidth, innerHeight);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    for (const p of this.piezas) this.pieza(p);
    for (const e of this.estallidos) this.estallido(e);
    for (const c of this.carteles) this.texto(c);
  }

  private soltar(p: Omit<Pieza, 'giro' | 'vueltas' | 'resta'>): void {
    this.piezas.push({
      ...p,
      giro: Math.random() * 6,
      vueltas: (Math.random() - 0.5) * 14,
      resta: VIDA_PIEZA,
    });
  }

  private cartel(texto: string, p: Punto, tamano: number, color: string, dura: number): void {
    this.carteles.push({ ...p, texto, tamano, color, dura, edad: 0 });
  }

  private pieza(p: Pieza): void {
    const { ctx } = this;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.globalAlpha = Math.min(1, p.resta / 400);
    ctx.fillStyle = p.color;
    if (p.papel) {
      ctx.rotate(p.giro);
      // As it spins it is sometimes seen edge-on, like real paper.
      ctx.scale(1, Math.cos(p.giro * 1.7));
      ctx.fillRect(-p.tamano, -p.tamano * 0.6, p.tamano * 2, p.tamano * 1.2);
    } else {
      ctx.beginPath();
      ctx.arc(0, 0, p.tamano, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = TINTA;
      ctx.lineWidth = p.tamano * 0.35;
      ctx.stroke();
    }
    ctx.restore();
  }

  private estallido({ x, y, radio, edad }: Estallido): void {
    const { ctx } = this;
    const t = edad / ESTALLIDO;
    const abre = 1 - (1 - t) ** 3;
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 + 0.3;
      const largo = i % 2 ? 0.45 : 0.8;
      const fuera = radio * (1.45 + abre * largo);
      // The line shortens from the inside until it disappears.
      const dentro = radio * 1.4 + (fuera - radio * 1.4) * t * t;
      ctx.moveTo(x + Math.cos(a) * dentro, y + Math.sin(a) * dentro);
      ctx.lineTo(x + Math.cos(a) * fuera, y + Math.sin(a) * fuera);
    }
    ctx.strokeStyle = TINTA;
    ctx.lineWidth = radio * 0.3 * (1 - t * 0.6);
    ctx.stroke();
    ctx.strokeStyle = '#ffe14d';
    ctx.lineWidth = radio * 0.15 * (1 - t * 0.6);
    ctx.stroke();
  }

  private texto(c: Cartel): void {
    const { ctx } = this;
    // It comes in oversized and settles back; at the end it fades out.
    const entra = Math.min(1, c.edad / 220);
    const escala = entra < 1 ? entra * (1 + 0.9 * (1 - entra)) : 1;
    ctx.save();
    // On a narrow window it shrinks until it fits, and moves away from the edge.
    const letra = (tamano: number) => `900 ${tamano}px 'Arial Black', Impact, system-ui, sans-serif`;
    ctx.font = letra(c.tamano);
    const ancho = ctx.measureText(c.texto).width + c.tamano * 0.24;
    const tamano = c.tamano * Math.min(1, (innerWidth * 0.94) / ancho);
    const mitad = (ancho * tamano) / c.tamano / 2;
    ctx.translate(Math.max(mitad, Math.min(innerWidth - mitad, c.x)), c.y);
    ctx.rotate(-0.07);
    ctx.scale(escala, escala);
    ctx.globalAlpha = Math.min(1, (c.dura - c.edad) / 250);
    ctx.font = letra(tamano);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.strokeStyle = TINTA;
    ctx.lineWidth = tamano * 0.24;
    ctx.strokeText(c.texto, 0, 0);
    ctx.fillStyle = c.color;
    ctx.fillText(c.texto, 0, 0);
    ctx.restore();
  }
}

function envejecer<T extends { edad: number }>(
  lista: T[],
  dt: number,
  dura: (elemento: T) => number,
): T[] {
  for (const e of lista) e.edad += dt;
  return lista.filter((e) => e.edad < dura(e));
}
