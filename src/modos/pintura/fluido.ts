import type { Calidad, Nivel } from '../../base/calidad';
import { Grafica } from '../../base/grafica';
import { PASO, type Lugar, type Trazo, type Yema } from './pinceles';
import {
  ACABADO, ARRASTRAR, CORREGIR, DIVERGENCIA, PRESION, REMOLINOS, ROTACION, TRAZO, VERTICES,
} from './shaders';

/** From 0 to 1. Opaque colors: where they meet they mix like paint, without adding light. */
const PALETA = ['#e63946', '#ff9f1c', '#ffe066', '#1fa187', '#f4f1e8'].map((hex) =>
  [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255),
);

/** Rows of each grid. The eye follows color, not velocity: this one can have four times fewer. */
const FILAS_VELOCIDAD = 180;
/** By quality level: it is the costliest part. */
const FILAS_PINTURA = [720, 540, 432] as const;
/** Pressure passes. With fewer, the paint gets slightly compressed. */
const REPASOS = [22, 16, 12] as const;
const REMOLINO = 9;
/** Seconds the movement takes to slow down. */
const FRENO = 1.6;
/** Constant drag, in image heights per second squared: the drawing ends up completely still. */
const CUAJO = 0.1;
/** Image heights. */
const RADIO = 0.0115;
const RADIO_EMPUJE = 0.018;
/** Radii beyond which a stroke is no longer visible: nothing is painted outside them. */
const BORDE = 3;
/** Steps without strokes until everything has stopped. From then on there is nothing to compute. */
const REPOSO = 6 / PASO;
/** Height in pixels of the saved image. */
const ALTO_RETRATO = 1080;

interface Malla {
  textura: WebGLTexture;
  destino: WebGLFramebuffer;
  ancho: number;
  alto: number;
}
/** A texture cannot be read and written at once: one is read, the other written, then swapped. */
interface Doble {
  lee: Malla;
  escribe: Malla;
}
interface Pasada {
  programa: WebGLProgram;
  lugares: Map<string, WebGLUniformLocation | null>;
}

/** The warning that the drawing is about to be erased. */
interface Gesto {
  punos: readonly Lugar[];
  avance: number;
}

/** Incompressible fluid on the GPU: it carries, forms swirls and corrects the pressure. */
export class Fluido {
  private readonly grafica: Grafica;
  private readonly gl: WebGL2RenderingContext;
  private readonly pasadas;
  private aspecto = 0;
  private nivel: Nivel = 0;
  private quieto = Infinity;
  private velocidad!: Doble;
  private presion!: Doble;
  private pintura!: Doble;
  private auxiliar!: Malla;

  constructor(private readonly lienzo: HTMLCanvasElement) {
    this.grafica = new Grafica(lienzo);
    const { gl } = this.grafica;
    this.gl = gl;
    if (!gl.getExtension('EXT_color_buffer_float') && !gl.getExtension('EXT_color_buffer_half_float')) {
      throw new Error('La tarjeta gráfica no puede simular el fluido.');
    }
    const pasada = (color: string, vertices?: string): Pasada => ({
      programa: this.grafica.programa(color, vertices),
      lugares: new Map(),
    });
    this.pasadas = {
      arrastrar: pasada(ARRASTRAR, VERTICES),
      trazo: pasada(TRAZO, VERTICES),
      rotacion: pasada(ROTACION, VERTICES),
      remolinos: pasada(REMOLINOS, VERTICES),
      divergencia: pasada(DIVERGENCIA, VERTICES),
      presion: pasada(PRESION, VERTICES),
      corregir: pasada(CORREGIR, VERTICES),
      acabado: pasada(ACABADO),
    };
  }

  /** On every new camera image. If its shape changes, the paint starts from scratch. */
  cargar(video: HTMLVideoElement, { nivel, escala }: Pick<Calidad, 'nivel' | 'escala'>): void {
    this.grafica.cargar(video, escala);
    const aspecto = video.videoWidth / video.videoHeight;
    if (aspecto === this.aspecto) {
      if (nivel !== this.nivel) this.ajustar(nivel);
      return;
    }
    this.aspecto = aspecto;
    this.nivel = nivel;
    const { gl } = this;
    for (const doble of [this.velocidad, this.presion, this.pintura]) {
      if (doble) [doble.lee, doble.escribe].forEach((m) => this.borrar(m));
    }
    if (this.auxiliar) this.borrar(this.auxiliar);
    this.velocidad = this.doble(FILAS_VELOCIDAD, gl.RG16F);
    this.presion = this.doble(FILAS_VELOCIDAD, gl.R16F);
    this.pintura = this.doble(FILAS_PINTURA[nivel], gl.RGBA16F);
    this.auxiliar = this.malla(FILAS_VELOCIDAD, gl.R16F);
  }

  /** Changes the detail of the paint without losing the drawing. */
  private ajustar(nivel: Nivel): void {
    this.nivel = nivel;
    const antes = this.pintura;
    this.pintura = this.doble(FILAS_PINTURA[nivel], this.gl.RGBA16F);
    this.pasar(this.pasadas.arrastrar, this.pintura, { campo: antes.lee, velocidad: this.velocidad.lee }, {
      dt: 0, queda: 1, caida: 0,
    });
    this.borrar(antes.lee);
    this.borrar(antes.escribe);
  }

  /** One simulation step, always of the same length. */
  avanzar(trazos: readonly Trazo[], caida: number): void {
    if (!this.aspecto) return;
    this.quieto = trazos.length > 0 || caida > 0 ? 0 : this.quieto + 1;
    if (this.quieto > REPOSO) return;
    const { pasadas: p, velocidad: v, presion, pintura, auxiliar } = this;
    for (const { x0, y0, x, y, vx, vy, color, pinta } of trazos) {
      const tramo = [x0, y0, x, y];
      this.trazar(v.lee, tramo, [vx, vy, 0, 1], RADIO_EMPUJE, 0.35);
      if (pinta) this.trazar(pintura.lee, tramo, [...PALETA[color]!, 1], RADIO, 0.75);
    }
    this.pasar(p.rotacion, auxiliar, { velocidad: v.lee });
    this.pasar(p.remolinos, v, { velocidad: v.lee, rotacion: auxiliar }, {
      dt: PASO, fuerza: REMOLINO, cuajo: CUAJO,
    });
    this.pasar(p.divergencia, auxiliar, { velocidad: v.lee });
    // It starts from the pressure of the previous step, which is almost right already.
    for (let i = 0; i < REPASOS[this.nivel]; i++) {
      this.pasar(p.presion, presion, { presion: presion.lee, divergencia: auxiliar });
    }
    this.pasar(p.corregir, v, { velocidad: v.lee, presion: presion.lee });
    this.pasar(p.arrastrar, v, { campo: v.lee, velocidad: v.lee }, {
      dt: PASO, queda: Math.exp(-PASO / FRENO), caida: 0,
    });
    this.pasar(p.arrastrar, pintura, { campo: pintura.lee, velocidad: v.lee }, {
      dt: PASO, queda: 1, caida,
    });
  }

  dibujar(yemas: readonly Yema[], { punos, avance }: Gesto, limpio = 0): void {
    this.grafica.comprobar();
    if (!this.aspecto) return;
    const { gl } = this;
    const lugares = new Float32Array(30);
    const tonos = new Float32Array(30);
    yemas.slice(0, 10).forEach(({ x, y, color, pinta }, i) => {
      lugares.set([x / this.aspecto, y, pinta ? 0.015 : 0.008], i * 3);
      tonos.set(PALETA[color]!, i * 3);
    });
    const { programa } = this.pasadas.acabado;
    gl.useProgram(programa);
    gl.uniform3fv(this.lugar(this.pasadas.acabado, 'yemas'), lugares);
    gl.uniform3fv(this.lugar(this.pasadas.acabado, 'tonos'), tonos);
    this.pasar(this.pasadas.acabado, null, { pintura: this.pintura.lee }, {
      avance, limpio, punos: [0, 1].flatMap((i) => [punos[i]?.x ?? 0, punos[i]?.y ?? 0]),
    });
  }

  /** Draws only the paint, large and on a light canvas, and hands it over to be copied. */
  retratar(copiar: (lienzo: HTMLCanvasElement) => void): void {
    const { width, height } = this.lienzo;
    this.lienzo.height = ALTO_RETRATO;
    this.lienzo.width = Math.round(ALTO_RETRATO * this.aspecto);
    this.dibujar([], { punos: [], avance: 0 }, 1);
    copiar(this.lienzo);
    this.lienzo.width = width;
    this.lienzo.height = height;
  }

  destruir(): void {
    this.grafica.destruir();
  }

  /**
   * Adds a brushstroke on top of what is there. Only its rectangle is processed: redoing the whole
   * grid for each finger was the costliest part of the entire mode.
   */
  private trazar(malla: Malla, tramo: number[], valor: number[], radio: number, fuerza: number): void {
    const { gl } = this;
    const [x0, y0, x1, y1] = tramo as [number, number, number, number];
    const borde = radio * BORDE;
    const izquierda = Math.floor((Math.min(x0, x1) - borde) * malla.alto);
    const arriba = Math.floor((Math.min(y0, y1) - borde) * malla.alto);
    const ancho = Math.ceil((Math.abs(x1 - x0) + borde * 2) * malla.alto) + 1;
    const alto = Math.ceil((Math.abs(y1 - y0) + borde * 2) * malla.alto) + 1;
    gl.enable(gl.SCISSOR_TEST);
    gl.scissor(izquierda, arriba, ancho, alto);
    gl.enable(gl.BLEND);
    gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    this.pasar(this.pasadas.trazo, malla, {}, { tramo, valor, radio, fuerza });
    gl.disable(gl.BLEND);
    gl.disable(gl.SCISSOR_TEST);
  }

  private pasar(
    pasada: Pasada,
    destino: Malla | Doble | null,
    texturas: Record<string, Malla>,
    valores: Record<string, number | number[]> = {},
  ): void {
    const { gl } = this;
    const malla = destino && ('lee' in destino ? destino.escribe : destino);
    const ancho = malla?.ancho ?? this.lienzo.width;
    const alto = malla?.alto ?? this.lienzo.height;
    gl.useProgram(pasada.programa);
    gl.bindFramebuffer(gl.FRAMEBUFFER, malla?.destino ?? null);
    gl.viewport(0, 0, ancho, alto);
    // 0 is always the video.
    Object.entries(texturas).forEach(([nombre, { textura }], i) => {
      gl.activeTexture(gl.TEXTURE1 + i);
      gl.bindTexture(gl.TEXTURE_2D, textura);
      gl.uniform1i(this.lugar(pasada, nombre), i + 1);
    });
    gl.uniform1f(this.lugar(pasada, 'aspecto'), this.aspecto);
    gl.uniform2f(this.lugar(pasada, 'celda'), 1 / ancho, 1 / alto);
    for (const [nombre, valor] of Object.entries(valores)) {
      const lugar = this.lugar(pasada, nombre);
      if (typeof valor === 'number') gl.uniform1f(lugar, valor);
      else gl.uniform4fv(lugar, valor);
    }
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.activeTexture(gl.TEXTURE0);
    if (destino && 'lee' in destino) {
      [destino.lee, destino.escribe] = [destino.escribe, destino.lee];
    }
  }

  private lugar({ programa, lugares }: Pasada, nombre: string): WebGLUniformLocation | null {
    let lugar = lugares.get(nombre);
    if (lugar === undefined) {
      lugar = this.gl.getUniformLocation(programa, nombre);
      lugares.set(nombre, lugar);
    }
    return lugar;
  }

  private doble(filas: number, formato: number): Doble {
    return { lee: this.malla(filas, formato), escribe: this.malla(filas, formato) };
  }

  private malla(alto: number, formato: number): Malla {
    const { gl } = this;
    const ancho = Math.round(alto * this.aspecto);
    const textura = gl.createTexture();
    const destino = gl.createFramebuffer();
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, textura);
    gl.texStorage2D(gl.TEXTURE_2D, 1, formato, ancho, alto);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, destino);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, textura, 0);
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
      throw new Error('La tarjeta gráfica no puede simular el fluido.');
    }
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    return { textura, destino, ancho, alto };
  }

  private borrar({ textura, destino }: Malla): void {
    this.gl.deleteTexture(textura);
    this.gl.deleteFramebuffer(destino);
  }
}
