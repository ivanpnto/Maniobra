import { Grafica } from '../../base/grafica';
import { RADIO, type Pelota } from './juego';
import { CUADRADO, FONDO, PELOTA } from './shaders';

/** Radios que ocupa el cuadrado de cada pelota, con su estela. */
const BORDE = 5;
const COLORES = [[0.93, 0.27, 0.2]] as const;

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
      ['centro', 'medio', 'borde', 'color', 'estela', 'giros', 'opacidad'].map((n) => [
        n,
        gl.getUniformLocation(this.pelota, n),
      ]),
    );
    // Los colores ya salen multiplicados por su opacidad.
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  }

  cargar(video: HTMLVideoElement): void {
    this.grafica.cargar(video);
  }

  /** `tiempo`, en segundos. */
  dibujar(pelotas: readonly Pelota[], tiempo: number): void {
    this.grafica.comprobar();
    const { gl } = this.grafica;
    const { centro, medio, borde, color, estela, giros, opacidad } = this.lugares;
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
      gl.uniform2f(centro!, p.x / aspecto, y);
      gl.uniform3fv(color!, COLORES[i % COLORES.length]!);
      gl.uniform2f(estela!, (p.vx * 0.1) / RADIO, (p.vy * 0.1) / RADIO);
      gl.uniform2f(giros!, p.giro, p.vuelta + (espera ? tiempo * 0.6 : 0));
      gl.uniform1f(opacidad!, espera ? 0.88 + 0.12 * Math.sin(tiempo * 4) : 1);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    });
  }

  destruir(): void {
    this.grafica.destruir();
  }
}
