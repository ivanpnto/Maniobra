import { Grafica } from '../../base/grafica';
import { RADIO, type Pelota } from './juego';
import { CUADRADO, FONDO, PELOTA } from './shaders';

/** Radios que ocupa el cuadrado de cada pelota, con su estela. */
const BORDE = 5;
/** Una por pelota: roja, amarilla y azul, que se distinguen también con daltonismo. */
export const COLORES = [[0.93, 0.27, 0.2], [1, 0.78, 0.16], [0.2, 0.55, 0.95]] as const;

/** La cámara tal cual, con las pelotas encima. */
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
    // Los colores ya salen multiplicados por su opacidad.
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  }

  cargar(video: HTMLVideoElement, escala: number): void {
    this.grafica.cargar(video, escala);
  }

  /** `tiempo`, en segundos. */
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
      // La que espera flota y late, para invitar a cogerla.
      const espera = p.estado === 'espera';
      const y = p.y + (espera ? Math.sin(tiempo * 2.2) * 0.012 : 0);
      // Y tiembla cuando está a punto de caer.
      const x = p.x + Math.sin(tiempo * 45) * 0.008 * Math.max(0, p.prisa * 2 - 1);
      gl.uniform2f(centro!, x / aspecto, y);
      gl.uniform3fv(color!, COLORES[i % COLORES.length]!);
      gl.uniform2f(estela!, (p.vx * 0.1) / RADIO, (p.vy * 0.1) / RADIO);
      // Se aplasta y rebota un par de veces antes de quedarse quieta, como si fuera de goma.
      gl.uniform1f(aplaste!, p.golpe * p.golpe * Math.cos((1 - p.golpe) * 9) * 0.32);
      gl.uniform1f(opacidad!, espera ? 0.88 + 0.12 * Math.sin(tiempo * 4) : 1);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    });
  }

  destruir(): void {
    this.grafica.destruir();
  }
}
