import type { Parte, Punto } from './cuerpo';
import type { HiloVisible, MarionetaVisible } from './marionetas';

type Ctx = CanvasRenderingContext2D;

const TINTA = '#1d1718';
const HUESO = '#fbf3df';
const ORO = '#ffb703';
/** Uno por mano, para distinguirlas de un vistazo. */
const TRAJES = [
  { tela: '#2b2440', color: '#e0355f', petalos: ['#1d9a8a', '#e0355f'], tocado: chistera },
  { tela: '#c2410c', color: '#1d9a8a', petalos: ['#f07f2e', '#7b4fc9'], tocado: corona },
] as const;
type Traje = (typeof TRAJES)[number];

const LADOS: { brazo: [Parte, Parte, Parte]; pierna: [Parte, Parte, Parte]; pie: 1 | -1 }[] = [
  { brazo: ['hombroB', 'codoB', 'manoB'], pierna: ['caderaB', 'rodillaB', 'pieB'], pie: -1 },
  { brazo: ['hombroA', 'codoA', 'manoA'], pierna: ['caderaA', 'rodillaA', 'pieA'], pie: 1 },
];
/** Altura y media anchura de cada costilla, desde los hombros. */
const COSTILLAS = [[0, 0.04], [0.018, 0.038], [0.036, 0.032], [0.053, 0.024]] as const;

/** Un esqueleto de dibujo animado. Las medidas van en altos de imagen. */
export function dibujarMarioneta(ctx: Ctx, m: MarionetaVisible): void {
  const { puntos: p } = m;
  const traje = TRAJES[m.traje % TRAJES.length]!;
  const hombros = medio(p.hombroA, p.hombroB);
  const cadera = medio(p.caderaA, p.caderaB);
  ctx.save();
  ctx.globalAlpha = m.opacidad;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  // De atrás adelante: hilos, piernas, tronco, brazos y cabeza.
  for (const h of m.hilos) hilo(ctx, h);
  for (const { pierna: [arriba, rodilla, abajo], pie: hacia } of LADOS) {
    hueso(ctx, p[arriba], p[rodilla], 0.0075);
    hueso(ctx, p[rodilla], p[abajo], 0.0065);
    entre(ctx, p[abajo], p[rodilla], () => pie(ctx, hacia));
  }
  entre(ctx, hombros, cadera, (largo) => tronco(ctx, largo, traje));
  for (const { brazo: [hombro, codo, muneca] } of LADOS) {
    hueso(ctx, p[hombro], p[codo], 0.0065);
    hueso(ctx, p[codo], p[muneca], 0.0058);
    // El codo queda «abajo», así que los dedos se dibujan hacia arriba.
    entre(ctx, p[muneca], p[codo], () => dedos(ctx));
  }
  entre(ctx, p.cabeza, hombros, () => cabeza(ctx, m.boca, traje));
  ctx.restore();
}

function hilo(ctx: Ctx, { desde, hasta, comba }: HiloVisible): void {
  ctx.beginPath();
  ctx.moveTo(desde.x, desde.y);
  ctx.quadraticCurveTo(
    (desde.x + hasta.x) / 2, (desde.y + hasta.y) / 2 + comba, hasta.x, hasta.y,
  );
  trazo(ctx, '#ffe9a8', 0.0022, '#0007', 0.005);
}

/** Caña con dos bolas en cada punta. El contorno va por fuera: se traza y luego se rellena. */
function hueso(ctx: Ctx, a: Punto, b: Punto, grosor: number): void {
  ctx.save();
  ctx.translate(a.x, a.y);
  ctx.rotate(Math.atan2(b.y - a.y, b.x - a.x));
  const largo = Math.hypot(b.x - a.x, b.y - a.y);
  ctx.beginPath();
  ctx.rect(0, -grosor * 0.55, largo, grosor * 1.1);
  for (const x of [0, largo]) {
    for (const y of [-grosor * 0.62, grosor * 0.62]) {
      ctx.moveTo(x + grosor * 0.85, y);
      ctx.arc(x, y, grosor * 0.85, 0, Math.PI * 2);
    }
  }
  pintar(ctx, HUESO, 0.007);
  ctx.restore();
}

function pie(ctx: Ctx, hacia: 1 | -1): void {
  // Llega con la pierna hacia abajo: se le da la vuelta para que el talón quede en su sitio.
  ctx.rotate(Math.PI);
  ctx.scale(hacia, 1);
  ctx.beginPath();
  ctx.moveTo(-0.01, -0.004);
  ctx.quadraticCurveTo(0.02, -0.008, 0.034, 0.008);
  ctx.lineTo(0.032, 0.013);
  ctx.lineTo(-0.011, 0.012);
  ctx.closePath();
  pintar(ctx, HUESO, 0.006);
}

function dedos(ctx: Ctx): void {
  ctx.beginPath();
  for (const angulo of [-0.65, -0.2, 0.25, 0.8]) {
    ctx.moveTo(0, -0.004);
    ctx.lineTo(Math.sin(angulo) * 0.02, -0.004 - Math.cos(angulo) * 0.02);
  }
  trazo(ctx, HUESO, 0.0055, TINTA, 0.0105);
}

function tronco(ctx: Ctx, largo: number, traje: Traje): void {
  // Pelvis.
  ctx.beginPath();
  ctx.moveTo(-0.034, largo - 0.012);
  ctx.quadraticCurveTo(0, largo + 0.004, 0.034, largo - 0.012);
  ctx.quadraticCurveTo(0.034, largo + 0.016, 0.012, largo + 0.02);
  ctx.quadraticCurveTo(0, largo + 0.01, -0.012, largo + 0.02);
  ctx.quadraticCurveTo(-0.034, largo + 0.016, -0.034, largo - 0.012);
  ctx.closePath();
  pintar(ctx, HUESO, 0.007);
  // Columna y costillas.
  ctx.beginPath();
  ctx.moveTo(0, -0.02);
  ctx.lineTo(0, largo);
  trazo(ctx, HUESO, 0.0085, TINTA, 0.014);
  for (const [y, ancho] of COSTILLAS) {
    ctx.beginPath();
    ctx.moveTo(-ancho, y + 0.007);
    ctx.quadraticCurveTo(0, y - 0.012, ancho, y + 0.007);
    trazo(ctx, HUESO, 0.0068, TINTA, 0.0125);
  }
  // Pajarita.
  ctx.beginPath();
  for (const lado of [-0.02, 0.02]) {
    ctx.moveTo(0, -0.004);
    ctx.lineTo(lado, -0.016);
    ctx.lineTo(lado, 0.008);
    ctx.closePath();
  }
  pintar(ctx, traje.color, 0.005);
  circulo(ctx, 0, -0.004, 0.0055);
  pintar(ctx, ORO, 0.003);
}

/** `boca`, de 0, cerrada, a 1, abierta del todo. */
function cabeza(ctx: Ctx, boca: number, traje: Traje): void {
  const baja = boca * 0.016;
  if (baja > 0.001) {
    ctx.beginPath();
    ctx.rect(-0.018, 0.02, 0.036, 0.016 + baja);
    ctx.fillStyle = TINTA;
    ctx.fill();
  }
  // Mandíbula.
  ctx.beginPath();
  ctx.moveTo(-0.021, 0.03 + baja);
  ctx.lineTo(0.021, 0.03 + baja);
  ctx.lineTo(0.018, 0.05 + baja);
  ctx.quadraticCurveTo(0, 0.056 + baja, -0.018, 0.05 + baja);
  ctx.closePath();
  pintar(ctx, HUESO, 0.007);
  // Cráneo.
  ctx.beginPath();
  ctx.moveTo(-0.043, -0.008);
  ctx.bezierCurveTo(-0.05, -0.062, 0.05, -0.062, 0.043, -0.008);
  ctx.quadraticCurveTo(0.042, 0.02, 0.022, 0.032);
  ctx.lineTo(-0.022, 0.032);
  ctx.quadraticCurveTo(-0.042, 0.02, -0.043, -0.008);
  ctx.closePath();
  pintar(ctx, HUESO, 0.007);

  [-0.018, 0.018].forEach((x, ojo) => {
    ctx.fillStyle = traje.petalos[ojo]!;
    for (let i = 0; i < 8; i++) {
      const angulo = (i / 8) * Math.PI * 2;
      circulo(ctx, x + Math.cos(angulo) * 0.0125, -0.004 + Math.sin(angulo) * 0.0125, 0.0046);
      ctx.fill();
    }
    circulo(ctx, x, -0.004, 0.0118);
    ctx.fillStyle = TINTA;
    ctx.fill();
    circulo(ctx, x, -0.004, 0.003 + boca * 0.002);
    ctx.fillStyle = ORO;
    ctx.fill();
  });
  // Nariz.
  ctx.beginPath();
  ctx.moveTo(0, 0.01);
  ctx.lineTo(0.006, 0.02);
  ctx.lineTo(-0.006, 0.02);
  ctx.closePath();
  ctx.fillStyle = TINTA;
  ctx.fill();
  // Dientes, arriba y abajo.
  ctx.beginPath();
  for (let i = -2; i <= 2; i++) {
    ctx.moveTo(i * 0.0072, 0.026);
    ctx.lineTo(i * 0.0072, 0.031);
    ctx.moveTo(i * 0.0072, 0.035 + baja);
    ctx.lineTo(i * 0.0072, 0.04 + baja);
  }
  ctx.strokeStyle = TINTA;
  ctx.lineWidth = 0.0022;
  ctx.stroke();
  traje.tocado(ctx, traje);
}

function chistera(ctx: Ctx, { tela, color }: { tela: string; color: string }): void {
  ctx.translate(-0.008, -0.042);
  ctx.rotate(-0.13);
  ctx.beginPath();
  ctx.roundRect(-0.026, -0.052, 0.052, 0.05, 0.004);
  pintar(ctx, tela, 0.005);
  ctx.fillStyle = color;
  ctx.fillRect(-0.0255, -0.016, 0.051, 0.012);
  ctx.beginPath();
  ctx.ellipse(0, -0.001, 0.045, 0.0085, 0, 0, Math.PI * 2);
  pintar(ctx, tela, 0.005);
}

/** Flores de lado a lado de la frente, con la más grande en el centro. */
function corona(ctx: Ctx, { tela, color }: { tela: string; color: string }): void {
  const flores = [[-0.038, -0.03, 0.8], [0.038, -0.03, 0.8], [-0.021, -0.045, 0.95],
    [0.021, -0.045, 0.95], [0, -0.051, 1.25]] as const;
  flores.forEach(([x, y, escala], n) => {
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const angulo = (i / 6) * Math.PI * 2 + n;
      const px = x + Math.cos(angulo) * 0.0085 * escala;
      const py = y + Math.sin(angulo) * 0.0085 * escala;
      ctx.moveTo(px + 0.0065 * escala, py);
      ctx.arc(px, py, 0.0065 * escala, 0, Math.PI * 2);
    }
    pintar(ctx, n === 2 || n === 3 ? color : tela, 0.005);
    circulo(ctx, x, y, 0.005 * escala);
    ctx.fillStyle = ORO;
    ctx.fill();
  });
}

/** Origen en `a` y `b` hacia abajo: así cada pieza se dibuja de pie. */
function entre(ctx: Ctx, a: Punto, b: Punto, dibujar: (largo: number) => void): void {
  ctx.save();
  ctx.translate(a.x, a.y);
  ctx.rotate(Math.atan2(b.y - a.y, b.x - a.x) - Math.PI / 2);
  dibujar(Math.hypot(b.x - a.x, b.y - a.y));
  ctx.restore();
}

function pintar(ctx: Ctx, relleno: string, contorno: number): void {
  ctx.strokeStyle = TINTA;
  ctx.lineWidth = contorno;
  ctx.stroke();
  ctx.fillStyle = relleno;
  ctx.fill();
}

function trazo(ctx: Ctx, color: string, grosor: number, borde: string, total: number): void {
  ctx.strokeStyle = borde;
  ctx.lineWidth = total;
  ctx.stroke();
  ctx.strokeStyle = color;
  ctx.lineWidth = grosor;
  ctx.stroke();
}

function circulo(ctx: Ctx, x: number, y: number, radio: number): void {
  ctx.beginPath();
  ctx.arc(x, y, radio, 0, Math.PI * 2);
}

function medio(a: Punto, b: Punto): Punto {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
}
