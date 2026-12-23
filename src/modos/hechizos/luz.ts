import { Grafica } from '../../base/grafica';
import { BALA, CUADRADO, ESCUDO, FONDO, FRANJA, FUEGO, IMPACTO, LUCES, RAYO } from './shaders';

interface Visible {
  /** Center from 0 to 1 relative to the image, not mirrored. */
  x: number;
  y: number;
  /** Size as a fraction of the image height. */
  radio: number;
  carga: number;
  fuerza: number;
}

export interface EscudoVisible extends Visible {
  id: number;
  angulo: number;
  /** From 0 to 1: how much it vibrates from a hit, and where the hit came from. */
  golpe: number;
  anguloGolpe: number;
}

export interface FuegoVisible extends Visible {
  /** Tilt from -1 to 1, in image coordinates. */
  viento: number;
  /** Changes the noise, so that two flames do not dance alike. */
  semilla: number;
}

export interface RayoVisible {
  /** Both pinches, from 0 to 1 relative to the image and not mirrored. */
  a: { x: number; y: number };
  b: { x: number; y: number };
  /** Palm size as a fraction of the height: it sets the scale of the zigzags. */
  grosor: number;
  fuerza: number;
  /** True while the hands hold it; false when it is fading. */
  saltando: boolean;
}

export interface BalaVisible {
  /** End of the trail and head, from 0 to 1 relative to the image and not mirrored. */
  a: { x: number; y: number };
  b: { x: number; y: number };
  /** Halo radius as a fraction of the height. */
  grosor: number;
  fuerza: number;
  /** False for the trail left behind after a bounce. */
  cabeza: boolean;
}

export interface ImpactoVisible {
  x: number;
  y: number;
  radio: number;
  /** From 1 to 0 as it fades. */
  fuerza: number;
  semilla: number;
}

export interface Escena {
  escudos: readonly EscudoVisible[];
  fuegos: readonly FuegoVisible[];
  rayos: readonly RayoVisible[];
  balas: readonly BalaVisible[];
  impactos: readonly ImpactoVisible[];
}

/** How many radii each spell's quad takes up, including its halo. */
const BORDE_ESCUDO = 1.7;
const BORDE_FUEGO = 3.2;
const BORDE_RAYO = 1.6;
const BORDE_BALA = 1.5;
const BORDE_IMPACTO = 1.2;

/** Draws the darkened camera and adds the light of each spell on top. */
export class Luz {
  private readonly grafica: Grafica;
  private readonly fondo: Shader;
  private readonly escudo: Shader;
  private readonly fuego: Shader;
  private readonly rayo: Shader;
  private readonly bala: Shader;
  private readonly impacto: Shader;

  constructor(private readonly lienzo: HTMLCanvasElement) {
    this.grafica = new Grafica(lienzo);
    const { gl } = this.grafica;
    this.fondo = new Shader(gl, this.grafica.programa(FONDO));
    this.escudo = new Shader(gl, this.grafica.programa(ESCUDO, CUADRADO));
    this.fuego = new Shader(gl, this.grafica.programa(FUEGO, CUADRADO));
    this.rayo = new Shader(gl, this.grafica.programa(RAYO, FRANJA));
    this.bala = new Shader(gl, this.grafica.programa(BALA, FRANJA));
    this.impacto = new Shader(gl, this.grafica.programa(IMPACTO, CUADRADO));
    // Light adds up: where two spells cross, it shines brighter.
    gl.blendFunc(gl.ONE, gl.ONE);
  }

  cargar(video: HTMLVideoElement, escala: number): void {
    this.grafica.cargar(video, escala);
  }

  /** `tiempo`, in seconds. */
  dibujar(escena: Escena, tiempo: number): void {
    this.grafica.comprobar();
    const { gl } = this.grafica;
    const aspecto = this.lienzo.width / this.lienzo.height;

    gl.disable(gl.BLEND);
    this.fondo.usar();
    this.fondo.numero('aspecto', aspecto);
    const { lugares, tonos } = luces(escena, tiempo);
    gl.uniform3fv(this.fondo.lugar('luces'), lugares);
    gl.uniform3fv(this.fondo.lugar('tonos'), tonos);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    gl.enable(gl.BLEND);
    const cuadrado = (shader: Shader, h: Omit<Visible, 'carga'>, borde: number) => {
      gl.uniform2f(shader.lugar('centro'), h.x, h.y);
      gl.uniform2f(shader.lugar('medio'), h.radio / aspecto, h.radio);
      shader.numero('borde', borde);
      shader.numero('tiempo', tiempo);
      shader.numero('fuerza', h.fuerza);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    };
    const franja = (shader: Shader, h: Omit<BalaVisible, 'cabeza'>, borde: number) => {
      gl.uniform2f(shader.lugar('a'), h.a.x, h.a.y);
      gl.uniform2f(shader.lugar('b'), h.b.x, h.b.y);
      shader.numero('aspecto', aspecto);
      shader.numero('grosor', h.grosor);
      shader.numero('borde', borde);
      shader.numero('tiempo', tiempo);
      shader.numero('fuerza', h.fuerza);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    };
    for (const f of escena.fuegos) {
      this.fuego.usar();
      this.fuego.numero('carga', f.carga);
      this.fuego.numero('viento', f.viento);
      this.fuego.numero('semilla', f.semilla);
      cuadrado(this.fuego, f, BORDE_FUEGO);
    }
    for (const e of escena.escudos) {
      this.escudo.usar();
      this.escudo.numero('carga', e.carga);
      this.escudo.numero('golpe', e.golpe);
      this.escudo.numero('anguloGolpe', e.anguloGolpe);
      this.escudo.numero('angulo', e.angulo);
      cuadrado(this.escudo, e, BORDE_ESCUDO);
    }
    for (const r of escena.rayos) {
      this.rayo.usar();
      this.rayo.numero('saltando', r.saltando ? 1 : 0);
      franja(this.rayo, r, BORDE_RAYO);
    }
    for (const b of escena.balas) {
      this.bala.usar();
      this.bala.numero('cabeza', b.cabeza ? 1 : 0);
      franja(this.bala, b, BORDE_BALA);
    }
    for (const i of escena.impactos) {
      this.impacto.usar();
      this.impacto.numero('semilla', i.semilla);
      cuadrado(this.impacto, i, BORDE_IMPACTO);
    }
  }

  destruir(): void {
    this.grafica.destruir();
  }
}

/** Spells light up the room. If there are more lights than slots, bullets are dropped. */
function luces(
  { fuegos, rayos, balas }: Escena,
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
    ...balas.filter((b) => b.cabeza).map((b) => {
      const i = b.fuerza * 0.4;
      return { lugar: [b.b.x, b.b.y, b.grosor * 4], tono: [i * 0.35, i, i * 0.4] };
    }),
  ];
  // Range 1 for the unused ones: their color is black, but dividing by 0 is not valid.
  const lugares = new Float32Array(LUCES * 3).fill(1);
  const tonos = new Float32Array(LUCES * 3);
  todas.slice(0, LUCES).forEach(({ lugar, tono }, i) => {
    lugares.set(lugar, i * 3);
    tonos.set(tono, i * 3);
  });
  return { lugares, tonos };
}

/** A WebGL program that remembers where each of its parameters is. */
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
