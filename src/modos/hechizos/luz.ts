import { Grafica } from '../../base/grafica';
import { CUADRADO, ESCUDO, FONDO, FRANJA, FUEGO, LUCES, RAYO } from './shaders';

interface Visible {
  /** Centro de 0 a 1 respecto a la imagen, sin espejo. */
  x: number;
  y: number;
  /** Tamaño en fracción del alto de la imagen. */
  radio: number;
  carga: number;
  fuerza: number;
}

export interface EscudoVisible extends Visible {
  angulo: number;
}

export interface FuegoVisible extends Visible {
  /** Inclinación de -1 a 1, en coordenadas de la imagen. */
  viento: number;
  /** Cambia el ruido, para que dos llamas no bailen igual. */
  semilla: number;
}

export interface RayoVisible {
  /** Los dos pellizcos, de 0 a 1 respecto a la imagen y sin espejo. */
  a: { x: number; y: number };
  b: { x: number; y: number };
  /** Tamaño de la palma en fracción del alto: da la escala de los quiebros. */
  grosor: number;
  fuerza: number;
  /** Cierto mientras las manos lo sostienen; falso cuando se apaga. */
  saltando: boolean;
}

/** Cuántos radios ocupa el cuadrado de cada hechizo, con su halo. */
const BORDE_ESCUDO = 1.7;
const BORDE_FUEGO = 3.2;
const BORDE_RAYO = 1.6;

/** Dibuja la cámara a oscuras y suma encima la luz de cada hechizo. */
export class Luz {
  private readonly grafica: Grafica;
  private readonly fondo: Shader;
  private readonly escudo: Shader;
  private readonly fuego: Shader;
  private readonly rayo: Shader;

  constructor(private readonly lienzo: HTMLCanvasElement) {
    this.grafica = new Grafica(lienzo);
    const { gl } = this.grafica;
    this.fondo = new Shader(gl, this.grafica.programa(FONDO));
    this.escudo = new Shader(gl, this.grafica.programa(ESCUDO, CUADRADO));
    this.fuego = new Shader(gl, this.grafica.programa(FUEGO, CUADRADO));
    this.rayo = new Shader(gl, this.grafica.programa(RAYO, FRANJA));
    // La luz se suma: donde se cruzan dos hechizos, brilla más.
    gl.blendFunc(gl.ONE, gl.ONE);
  }

  cargar(video: HTMLVideoElement): void {
    this.grafica.cargar(video);
  }

  /** `tiempo`, en segundos. */
  dibujar(
    escudos: readonly EscudoVisible[],
    fuegos: readonly FuegoVisible[],
    rayos: readonly RayoVisible[],
    tiempo: number,
  ): void {
    this.grafica.comprobar();
    const { gl } = this.grafica;
    const aspecto = this.lienzo.width / this.lienzo.height;

    gl.disable(gl.BLEND);
    this.fondo.usar();
    this.fondo.numero('aspecto', aspecto);
    const { lugares, tonos } = luces(fuegos, rayos, tiempo);
    gl.uniform3fv(this.fondo.lugar('luces'), lugares);
    gl.uniform3fv(this.fondo.lugar('tonos'), tonos);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    gl.enable(gl.BLEND);
    const cuadrado = (shader: Shader, h: Visible, borde: number) => {
      gl.uniform2f(shader.lugar('centro'), h.x, h.y);
      gl.uniform2f(shader.lugar('medio'), h.radio / aspecto, h.radio);
      shader.numero('borde', borde);
      shader.numero('tiempo', tiempo);
      shader.numero('carga', h.carga);
      shader.numero('fuerza', h.fuerza);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    };
    for (const f of fuegos) {
      this.fuego.usar();
      this.fuego.numero('viento', f.viento);
      this.fuego.numero('semilla', f.semilla);
      cuadrado(this.fuego, f, BORDE_FUEGO);
    }
    for (const e of escudos) {
      this.escudo.usar();
      this.escudo.numero('angulo', e.angulo);
      cuadrado(this.escudo, e, BORDE_ESCUDO);
    }
    for (const r of rayos) {
      this.rayo.usar();
      gl.uniform2f(this.rayo.lugar('a'), r.a.x, r.a.y);
      gl.uniform2f(this.rayo.lugar('b'), r.b.x, r.b.y);
      this.rayo.numero('aspecto', aspecto);
      this.rayo.numero('grosor', r.grosor);
      this.rayo.numero('borde', BORDE_RAYO);
      this.rayo.numero('tiempo', tiempo);
      this.rayo.numero('fuerza', r.fuerza);
      this.rayo.numero('saltando', r.saltando ? 1 : 0);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
  }

  destruir(): void {
    this.grafica.destruir();
  }
}

/** Llamas y rayos iluminan la habitación, y su luz tiembla con ellos. */
function luces(
  fuegos: readonly FuegoVisible[],
  rayos: readonly RayoVisible[],
  tiempo: number,
): { lugares: Float32Array; tonos: Float32Array } {
  const titila = 1 + 0.08 * Math.sin(tiempo * 17) + 0.05 * Math.sin(tiempo * 29);
  const todas = [
    ...fuegos.map((f) => {
      const i = (f.fuerza * 0.5 + f.carga * f.carga * 0.2) * titila;
      return { lugar: [f.x, f.y - f.radio, f.radio * 3.5], tono: [i, i * 0.45, i * 0.16] };
    }),
    ...rayos.map((r) => {
      const i = r.fuerza * 0.35 * titila;
      const lugar = [(r.a.x + r.b.x) / 2, (r.a.y + r.b.y) / 2, r.grosor * 4];
      return { lugar, tono: [i * 0.7, i * 0.45, i] };
    }),
  ];
  // Alcance 1 en las que sobran: su tono es negro, pero dividir entre 0 no vale.
  const lugares = new Float32Array(LUCES * 3).fill(1);
  const tonos = new Float32Array(LUCES * 3);
  todas.slice(0, LUCES).forEach(({ lugar, tono }, i) => {
    lugares.set(lugar, i * 3);
    tonos.set(tono, i * 3);
  });
  return { lugares, tonos };
}

/** Un programa de WebGL que recuerda dónde está cada uno de sus parámetros. */
class Shader {
  private readonly lugares = new Map<string, WebGLUniformLocation | null>();

  constructor(
    private readonly gl: WebGL2RenderingContext,
    private readonly programa: WebGLProgram,
  ) {}

  usar(): void {
    this.gl.useProgram(this.programa);
  }

  lugar(nombre: string): WebGLUniformLocation | null {
    let lugar = this.lugares.get(nombre);
    if (lugar === undefined) {
      lugar = this.gl.getUniformLocation(this.programa, nombre);
      this.lugares.set(nombre, lugar);
    }
    return lugar;
  }

  numero(nombre: string, valor: number): void {
    this.gl.uniform1f(this.lugar(nombre), valor);
  }
}
