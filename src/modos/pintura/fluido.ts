import { Grafica } from '../../base/grafica';
import { PASO, type Lugar, type Trazo, type Yema } from './pinceles';
import {
  ACABADO, ARRASTRAR, CORREGIR, DIVERGENCIA, PRESION, REMOLINOS, ROTACION, TRAZO, VERTICES,
} from './shaders';

/** De 0 a 1. Colores opacos: donde se juntan se mezclan como la pintura, sin sumar luz. */
const PALETA = ['#e63946', '#ff9f1c', '#ffe066', '#1fa187', '#f4f1e8'].map((hex) =>
  [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255),
);

/** Filas de cada malla. El ojo sigue el color, no la velocidad: esta puede ser cuatro veces menor. */
const FILAS_VELOCIDAD = 180;
const FILAS_PINTURA = 720;
/** Repasos de la presión. Menos ahorra poco y deja que la pintura se comprima. */
const REPASOS = 22;
const REMOLINO = 9;
/** Segundos que tarda en frenarse el movimiento. */
const FRENO = 1.6;
/** Freno constante, en altos de imagen por segundo al cuadrado: el dibujo acaba quieto del todo. */
const CUAJO = 0.1;
/** Altos de imagen. */
const RADIO = 0.0115;
const RADIO_EMPUJE = 0.018;
/** Alto en píxeles de la imagen que se guarda. */
const ALTO_RETRATO = 1080;

interface Malla {
  textura: WebGLTexture;
  destino: WebGLFramebuffer;
  ancho: number;
  alto: number;
}
/** No se puede leer y escribir la misma textura: se lee una, se escribe la otra y se cambian. */
interface Doble {
  lee: Malla;
  escribe: Malla;
}
interface Pasada {
  programa: WebGLProgram;
  lugares: Map<string, WebGLUniformLocation | null>;
}

/** El aviso de que se va a borrar. */
interface Gesto {
  punos: readonly Lugar[];
  avance: number;
}

/** Fluido incompresible en la gráfica: arrastra, forma remolinos y corrige la presión. */
export class Fluido {
  private readonly grafica: Grafica;
  private readonly gl: WebGL2RenderingContext;
  private readonly pasadas;
  private aspecto = 0;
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

  /** Con cada imagen nueva de la cámara. Si cambia de forma, la pintura empieza de cero. */
  cargar(video: HTMLVideoElement): void {
    this.grafica.cargar(video);
    const aspecto = this.lienzo.width / this.lienzo.height;
    if (aspecto === this.aspecto) return;
    this.aspecto = aspecto;
    const { gl } = this;
    for (const doble of [this.velocidad, this.presion, this.pintura]) {
      if (doble) [doble.lee, doble.escribe].forEach((m) => this.borrar(m));
    }
    if (this.auxiliar) this.borrar(this.auxiliar);
    const doble = (filas: number, formato: number): Doble => ({
      lee: this.malla(filas, formato),
      escribe: this.malla(filas, formato),
    });
    this.velocidad = doble(FILAS_VELOCIDAD, gl.RG16F);
    this.presion = doble(FILAS_VELOCIDAD, gl.R16F);
    this.pintura = doble(FILAS_PINTURA, gl.RGBA16F);
    this.auxiliar = this.malla(FILAS_VELOCIDAD, gl.R16F);
  }

  /** Un paso de la simulación, siempre de la misma duración. */
  avanzar(trazos: readonly Trazo[], caida: number): void {
    if (!this.aspecto) return;
    const { pasadas: p, velocidad: v, presion, pintura, auxiliar } = this;
    for (const { x0, y0, x, y, vx, vy, color, pinta } of trazos) {
      const tramo = [x0, y0, x, y];
      this.pasar(p.trazo, v, { campo: v.lee }, {
        tramo, valor: [vx, vy, 0, 0], radio: RADIO_EMPUJE, fuerza: 0.35,
      });
      if (pinta) {
        this.pasar(p.trazo, pintura, { campo: pintura.lee }, {
          tramo, valor: [...PALETA[color]!, 1], radio: RADIO, fuerza: 0.75,
        });
      }
    }
    this.pasar(p.rotacion, auxiliar, { velocidad: v.lee });
    this.pasar(p.remolinos, v, { velocidad: v.lee, rotacion: auxiliar }, {
      dt: PASO, fuerza: REMOLINO, cuajo: CUAJO,
    });
    this.pasar(p.divergencia, auxiliar, { velocidad: v.lee });
    // Se parte de la presión del paso anterior, que ya casi vale.
    for (let i = 0; i < REPASOS; i++) {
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

  /** Dibuja solo la pintura, en grande y sobre un lienzo claro, y la entrega para copiarla. */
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
    // La 0 es siempre el vídeo.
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
