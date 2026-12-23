import type { Punto } from './cuerpo';
import type { MarionetaVisible } from './marionetas';

type Ctx = CanvasRenderingContext2D;

/** Cómo pasar de altos de imagen a píxeles del lienzo. */
export interface Vista {
  ancho: number;
  alto: number;
  /** Píxeles por alto de imagen, y dónde cae el punto (0, 0). La imagen va en espejo. */
  escala: number;
  x: number;
  y: number;
}

/** Algo que debe verse aunque la sala esté a oscuras. */
export interface Luz extends Punto {
  radio: number;
}

interface Foco extends Punto {
  fuerza: number;
}

/** Distancia del suelo al borde de abajo, en altos de imagen. */
export const FONDO_SUELO = 0.06;
/** Partes del ancho y del alto de la ventana que tapa el telón abierto. */
const TELON = 0.085;
const BAMBALINA = 0.05;
/** Milisegundos que tarda en abrirse. */
const APERTURA = 1500;
/** Oscuridad con marionetas en escena y sin ellas: sin función, conviene verse la cara. */
const FUNCION = 0.74;
const ESPERA = 0.42;
/** Los focos llegan un poco tarde, como si los moviera alguien. */
const RETRASO_FOCO = 180;
const ENCENDER = 350;
const CONOS = 8;
/** La penumbra se calcula en pequeño: es borrosa, y así cuesta dieciséis veces menos. */
const REDUCCION = 4;

/** Todo lo que rodea a las marionetas. Los decorados fijos se pintan una vez por tamaño. */
export class Escenario {
  private focos = new Map<number, Foco>();
  private oscuridad = ESPERA;
  private abierto: number;
  private readonly penumbra = document.createElement('canvas');
  private readonly tablas = document.createElement('canvas');
  private readonly telon = document.createElement('canvas');
  private readonly bambalina = document.createElement('canvas');

  /** Con `calma` el telón ya está abierto: es para quien pide menos movimiento. */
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

  /** Detrás de las marionetas: sala a oscuras, suelo y haces de luz. `suelo`, en altos de imagen. */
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

  /** Delante de todo. */
  marco(ctx: Ctx, { ancho, alto }: Vista): void {
    // Arranca y frena con suavidad, como tirado por una cuerda.
    const t = this.abierto * this.abierto * (3 - 2 * this.abierto);
    // Al abrirse, la misma tela ocupa menos: los pliegues se aprietan solos.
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

  /** Una capa oscura con agujeros suaves donde hay luz. */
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

  /** Un cono de luz desde el techo y su charco en el suelo. */
  private haz(ctx: Ctx, vista: Vista, foco: Foco, ySuelo: number): void {
    const { ancho, escala } = vista;
    const x = vista.x - foco.x * escala;
    // Cuelga más centrado que la marioneta: el haz entra inclinado.
    const lampara = ancho / 2 + (x - ancho / 2) * 0.55;
    const radio = 0.17 * escala;
    const cono = ctx.createLinearGradient(0, 0, 0, ySuelo);
    cono.addColorStop(0, `rgb(255 232 180 / ${0.22 * foco.fuerza})`);
    cono.addColorStop(1, `rgb(255 232 180 / ${0.07 * foco.fuerza})`);
    ctx.fillStyle = cono;
    // Conos cada vez más estrechos: el borde se difumina sin tener que desenfocar.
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

/** Las sombras se juntan y oscurecen cuanto más cerca del suelo está cada parte. */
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

/** Media embocadura con pliegues; se estira al dibujarla. */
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
  // Ribete dorado en el borde que se abre.
  const oro = ctx.createLinearGradient(w - 34, 0, w, 0);
  oro.addColorStop(0, '#7a4d12');
  oro.addColorStop(0.5, '#ffd36b');
  oro.addColorStop(1, '#8a5a17');
  ctx.fillStyle = oro;
  ctx.fillRect(w - 34, 0, 34, h);
}

/** La tela de arriba, en ondas con fleco. Es corta: las puntas de los dedos quedan justo debajo. */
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

/** Tablas que se abren hacia el público. */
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
