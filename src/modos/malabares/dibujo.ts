import { Grafica } from '../../base/grafica';
import { RADIO, type Pelota } from './juego';
import { CUADRADO, FONDO, PELOTA } from './shaders';

/** Radii covered by each ball's quad, including its trail. */
const BORDE = 5;
/** One per ball: red, yellow and blue, which can also be told apart with color blindness. */
export const COLORES = [[0.93, 0.27, 0.2], [1, 0.78, 0.16], [0.2, 0.55, 0.95]] as const;

/** The camera as it is, with the balls on top. */
export class Dibujo {
  private readonly grafica: Grafica;
  private readonly fondo: WebGLProgram;
  private readonly pelota: WebGLProgram;
  private readonly lugares: Record<string, WebGLUniformLocation | null>;

  constructor(private readonly lienzo: HTMLCanvasElement) {
    this.grafica = new Grafica(lienzo);
    const { gl } = this.grafica;
    this.fondo = this.grafica.programa(FONDO);
    this.pelota = this.grafica.programa(PELOTA, CUADRADO);
    this.lugares = Object.fromEntries(
      ['centro', 'medio', 'borde', 'color', 'estela', 'aplaste', 'opacidad'].map((n) => [
        n,
        gl.getUniformLocation(this.pelota, n),
      ]),
    );
    // Colors already come multiplied by their opacity.
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  }

  cargar(video: HTMLVideoElement, escala: number): void {
    this.grafica.cargar(video, escala);
  }

  /** `tiempo`, in seconds. */
  dibujar(pelotas: readonly Pelota[], tiempo: number): void {
    this.grafica.comprobar();
    const { gl } = this.grafica;
    const { centro, medio, borde, color, estela, aplaste, opacidad } = this.lugares;
    const aspecto = this.lienzo.width / this.lienzo.height;

    gl.disable(gl.BLEND);
    gl.useProgram(this.fondo);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    gl.enable(gl.BLEND);
    gl.useProgram(this.pelota);
    gl.uniform1f(borde!, BORDE);
    gl.uniform2f(medio!, RADIO / aspecto, RADIO);
    pelotas.forEach((p, i) => {
      // The waiting one floats and pulses, inviting you to catch it.
      const espera = p.estado === 'espera';
      const y = p.y + (espera ? Math.sin(tiempo * 2.2) * 0.012 : 0);
      // And it shakes when it is about to fall.
      const x = p.x + Math.sin(tiempo * 45) * 0.008 * Math.max(0, p.prisa * 2 - 1);
      gl.uniform2f(centro!, x / aspecto, y);
      gl.uniform3fv(color!, COLORES[i % COLORES.length]!);
      gl.uniform2f(estela!, (p.vx * 0.1) / RADIO, (p.vy * 0.1) / RADIO);
      // It squashes and bounces a couple of times before settling, as if made of rubber.
      gl.uniform1f(aplaste!, p.golpe * p.golpe * Math.cos((1 - p.golpe) * 9) * 0.32);
      gl.uniform1f(opacidad!, espera ? 0.88 + 0.12 * Math.sin(tiempo * 4) : 1);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    });
  }

  destruir(): void {
    this.grafica.destruir();
  }
}
