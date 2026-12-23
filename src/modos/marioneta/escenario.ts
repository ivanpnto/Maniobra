import type { Punto } from './cuerpo';
import type { MarionetaVisible } from './marionetas';

type Ctx = CanvasRenderingContext2D;

/** How to go from image heights to canvas pixels. */
export interface Vista {
  ancho: number;
  alto: number;
  /** Pixels per image height, and where point (0, 0) lands. The image is mirrored. */
  escala: number;
  x: number;
  y: number;
}

/** Something that must be visible even with the room dark. */
export interface Luz extends Punto {
  radio: number;
}

interface Foco extends Punto {
  fuerza: number;
}

/** Distance from the floor to the bottom edge, in image heights. */
export const FONDO_SUELO = 0.06;
/** Shares of the window width and height covered by the open curtain. */
const TELON = 0.085;
const BAMBALINA = 0.05;
/** Milliseconds it takes to open. */
const APERTURA = 1500;
/** Darkness with puppets on stage and without them: with no show, it is nice to see your face. */
const FUNCION = 0.74;
const ESPERA = 0.42;
/** The spotlights arrive a little late, as if someone were moving them. */
const RETRASO_FOCO = 180;
const ENCENDER = 350;
const CONOS = 8;
/** The gloom is computed small: it is blurry, and this makes it sixteen times cheaper. */
const REDUCCION = 4;

/** Everything around the puppets. Static scenery is painted once per size. */
export class Escenario {
  private focos = new Map<number, Foco>();
  private oscuridad = ESPERA;
  private abierto: number;
  private readonly penumbra = document.createElement('canvas');
  private readonly tablas = document.createElement('canvas');
  private readonly telon = document.createElement('canvas');
  private readonly bambalina = document.createElement('canvas');

  /** With `calma` the curtain is already open: it is for people who ask for less motion. */
  constructor(calma: boolean) {
    this.abierto = calma ? 1 : 0;
    pintarTelon(this.telon);
  }

  actualizar(marionetas: readonly MarionetaVisible[], dt: number): void {
    this.abierto = Math.min(1, this.abierto + dt / APERTURA);
    const destino = marionetas.length > 0 ? FUNCION : ESPERA;
    this.oscuridad += (destino - this.oscuridad) * (1 - Math.exp(-dt / ENCENDER));
    const avance = 1 - Math.exp(-dt / RETRASO_FOCO);
    for (const { id, puntos: { hombroA: { x, y } }, opacidad } of marionetas) {
      const foco = this.focos.get(id) ?? { x, y, fuerza: 0 };
      foco.x += (x - foco.x) * avance;
      foco.y += (y - foco.y) * avance;
      foco.fuerza = opacidad;
      this.focos.set(id, foco);
    }
    for (const id of this.focos.keys()) {
      if (!marionetas.some((m) => m.id === id)) this.focos.delete(id);
    }
  }

  /** Behind the puppets: dark room, floor and light beams. `suelo`, in image heights. */
  fondo(ctx: Ctx, vista: Vista, suelo: number, luces: readonly Luz[]): void {
    const { ancho, alto, escala } = vista;
    const ySuelo = vista.y + suelo * escala;
    this.apagar(vista, luces);
    ctx.drawImage(this.penumbra, 0, 0, ancho, alto);

    const arriba = Math.round(ySuelo - FONDO_SUELO * escala * 0.9);
    if (this.tablas.width !== ancho || this.tablas.height !== alto - arriba) {
      this.tablas.width = ancho;
      this.tablas.height = Math.max(1, alto - arriba);
      pintarTablas(this.tablas);
    }
    ctx.drawImage(this.tablas, 0, arriba);

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const foco of this.focos.values()) this.haz(ctx, vista, foco, ySuelo);
    ctx.restore();
  }

  /** In front of everything. */
  marco(ctx: Ctx, { ancho, alto }: Vista): void {
    // It starts and stops smoothly, as if pulled by a rope.
    const t = this.abierto * this.abierto * (3 - 2 * this.abierto);
    // As it opens, the same cloth takes less room: the folds tighten on their own.
    const tela = Math.ceil(ancho * (0.51 + (TELON - 0.51) * t));
    ctx.drawImage(this.telon, 0, 0, tela, alto);
    ctx.save();
    ctx.translate(ancho, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(this.telon, 0, 0, tela, alto);
    ctx.restore();

    const caida = Math.round(alto * BAMBALINA * 1.7);
    if (this.bambalina.width !== ancho || this.bambalina.height !== caida) {
      this.bambalina.width = ancho;
      this.bambalina.height = caida;
      pintarBambalina(this.bambalina);
    }
    ctx.drawImage(this.bambalina, 0, 0);
  }

  /** A dark layer with soft holes where there is light. */
  private apagar({ ancho, alto, escala, x, y }: Vista, luces: readonly Luz[]): void {
    const { penumbra } = this;
    const w = Math.ceil(ancho / REDUCCION);
    const h = Math.ceil(alto / REDUCCION);
    if (penumbra.width !== w || penumbra.height !== h) {
      penumbra.width = w;
      penumbra.height = h;
    }
    const ctx = penumbra.getContext('2d')!;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'copy';
    ctx.fillStyle = `rgb(9 5 14 / ${this.oscuridad})`;
    ctx.fillRect(0, 0, w, h);
    ctx.globalCompositeOperation = 'destination-out';
    ctx.scale(1 / REDUCCION, 1 / REDUCCION);
    for (const luz of luces) {
      halo(ctx, x - luz.x * escala, y + luz.y * escala, luz.radio * escala, '0 0 0', 0.95);
    }
    for (const foco of this.focos.values()) {
      halo(ctx, x - foco.x * escala, y + (foco.y + 0.07) * escala, 0.3 * escala, '0 0 0', 0.6 * foco.fuerza);
    }
  }

  /** A cone of light from the ceiling and its pool on the floor. */
  private haz(ctx: Ctx, vista: Vista, foco: Foco, ySuelo: number): void {
    const { ancho, escala } = vista;
    const x = vista.x - foco.x * escala;
    // It hangs closer to the center than the puppet: the beam comes in at an angle.
    const lampara = ancho / 2 + (x - ancho / 2) * 0.55;
    const radio = 0.17 * escala;
    const cono = ctx.createLinearGradient(0, 0, 0, ySuelo);
    cono.addColorStop(0, `rgb(255 232 180 / ${0.22 * foco.fuerza})`);
    cono.addColorStop(1, `rgb(255 232 180 / ${0.07 * foco.fuerza})`);
    ctx.fillStyle = cono;
    // Narrower and narrower cones: the edge softens without any blurring.
    ctx.globalAlpha = 1.4 / CONOS;
    for (let i = 0; i < CONOS; i++) {
      const k = 1.05 - (i / CONOS) * 0.6;
      ctx.beginPath();
      ctx.moveTo(lampara - 0.02 * escala * k, 0);
      ctx.lineTo(lampara + 0.02 * escala * k, 0);
      ctx.lineTo(x + radio * k, ySuelo);
      ctx.ellipse(x, ySuelo, radio * k, radio * 0.2 * k, 0, 0, Math.PI);
      ctx.closePath();
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.save();
    ctx.translate(x, ySuelo);
    ctx.scale(1, 0.2);
    halo(ctx, 0, 0, radio * 1.15, '255 214 140', 0.6 * foco.fuerza);
    ctx.restore();
  }
}

/** Shadows come together and darken the closer each part is to the floor. */
export function dibujarSombra(ctx: Ctx, m: MarionetaVisible, suelo: number): void {
  const { pieA, pieB, cabeza, caderaA } = m.puntos;
  const altura = suelo - Math.max(pieA.y, pieB.y, cabeza.y, caderaA.y);
  const cerca = Math.max(0, 1 - altura / 0.5);
  const xs = [pieA.x, pieB.x, cabeza.x, caderaA.x];
  const desde = Math.min(...xs);
  const hasta = Math.max(...xs);
  ctx.beginPath();
  ctx.ellipse(
    (desde + hasta) / 2, suelo + 0.012, (hasta - desde) / 2 + 0.05, 0.012, 0, 0, Math.PI * 2,
  );
  ctx.fillStyle = `rgb(10 4 2 / ${(0.15 + 0.4 * cerca) * m.opacidad})`;
  ctx.fill();
}

function halo(ctx: Ctx, x: number, y: number, radio: number, color: string, fuerza: number): void {
  const g = ctx.createRadialGradient(x, y, 0, x, y, radio);
  g.addColorStop(0, `rgb(${color} / ${fuerza})`);
  g.addColorStop(0.55, `rgb(${color} / ${fuerza * 0.8})`);
  g.addColorStop(1, `rgb(${color} / 0)`);
  ctx.fillStyle = g;
  ctx.fillRect(x - radio, y - radio, radio * 2, radio * 2);
}

/** Half of the curtain with its folds; it is stretched when drawn. */
function pintarTelon(lienzo: HTMLCanvasElement): void {
  const w = (lienzo.width = 640);
  const h = (lienzo.height = 720);
  const ctx = lienzo.getContext('2d')!;
  const pliegues = 9;
  for (let x = 0; x < w; x++) {
    const fase = (x / w) * pliegues * Math.PI * 2;
    const luz = 0.5 + 0.38 * Math.sin(fase) + 0.12 * Math.sin(fase * 2.3 + 1);
    ctx.fillStyle = `rgb(${62 + 128 * luz} ${8 + 20 * luz} ${20 + 26 * luz})`;
    ctx.fillRect(x, 0, 1, h);
  }
  const sombra = ctx.createLinearGradient(0, 0, 0, h);
  sombra.addColorStop(0, '#0009');
  sombra.addColorStop(0.25, '#0000');
  sombra.addColorStop(0.75, '#0000');
  sombra.addColorStop(1, '#0008');
  ctx.fillStyle = sombra;
  ctx.fillRect(0, 0, w, h);
  // Golden trim on the edge that opens.
  const oro = ctx.createLinearGradient(w - 34, 0, w, 0);
  oro.addColorStop(0, '#7a4d12');
  oro.addColorStop(0.5, '#ffd36b');
  oro.addColorStop(1, '#8a5a17');
  ctx.fillStyle = oro;
  ctx.fillRect(w - 34, 0, 34, h);
}

/** The top cloth, in waves with a fringe. It is short: the fingertips end up right below. */
function pintarBambalina(lienzo: HTMLCanvasElement): void {
  const { width: w, height: h } = lienzo;
  const ctx = lienzo.getContext('2d')!;
  const ondas = Math.max(5, Math.round(w / h / 2.6));
  const paso = w / ondas;
  const recto = h * 0.35;
  const fleco = h * 0.1;
  for (const [baja, color] of [[0, '#d9a441'], [fleco, '']] as const) {
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, recto - baja);
    for (let i = 0; i < ondas; i++) {
      ctx.quadraticCurveTo((i + 0.5) * paso, h * 1.55 - baja, (i + 1) * paso, recto - baja);
    }
    ctx.lineTo(w, 0);
    ctx.closePath();
    if (color) {
      ctx.fillStyle = color;
    } else {
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#4a0a18');
      g.addColorStop(1, '#b81f38');
      ctx.fillStyle = g;
    }
    ctx.fill();
  }
}

/** Floorboards that fan out towards the audience. */
function pintarTablas(lienzo: HTMLCanvasElement): void {
  const { width: w, height: h } = lienzo;
  const ctx = lienzo.getContext('2d')!;
  const tonos = ['#6b4022', '#7a4a28', '#623a1e', '#744524'];
  const tablas = 16;
  for (let i = 0; i < tablas; i++) {
    const cerca = (k: number) => w / 2 + (k / tablas - 0.5) * w * 1.35;
    const lejos = (k: number) => w / 2 + (k / tablas - 0.5) * w * 1.02;
    ctx.beginPath();
    ctx.moveTo(lejos(i), 0);
    ctx.lineTo(lejos(i + 1), 0);
    ctx.lineTo(cerca(i + 1), h);
    ctx.lineTo(cerca(i), h);
    ctx.closePath();
    ctx.fillStyle = tonos[(i * 7) % tonos.length]!;
    ctx.fill();
    ctx.strokeStyle = '#2a160a';
    ctx.lineWidth = Math.max(1, h * 0.02);
    ctx.stroke();
  }
  const luz = ctx.createLinearGradient(0, 0, 0, h);
  luz.addColorStop(0, '#000b');
  luz.addColorStop(0.35, '#0005');
  luz.addColorStop(1, '#0007');
  ctx.fillStyle = luz;
  ctx.fillRect(0, 0, w, h);
}
