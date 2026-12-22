import { Grafica } from '../../base/grafica';

export interface EscudoVisible {
  /** Centro de 0 a 1 respecto a la imagen, sin espejo. */
  x: number;
  y: number;
  /** Radio en fracción del alto de la imagen. */
  radio: number;
  angulo: number;
  carga: number;
  fuerza: number;
}

const FONDO = `#version 300 es
precision mediump float;
in vec2 uv;
out vec4 salida;
uniform sampler2D imagen;
void main() {
  // La cámara, más oscura: la luz de los hechizos necesita contraste.
  salida = vec4(texture(imagen, uv).rgb * 0.42, 1.0);
}`;

/** Un cuadrado alrededor del hechizo: solo se calculan los píxeles que puede iluminar. */
const CUADRADO = `#version 300 es
uniform vec2 centro;
uniform vec2 medio;
out vec2 p;
const float BORDE = 1.7;
void main() {
  p = (vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.0 - 1.0) * BORDE;
  vec2 lugar = centro + p * medio;
  gl_Position = vec4(lugar.x * 2.0 - 1.0, 1.0 - lugar.y * 2.0, 0.0, 1.0);
}`;

const ESCUDO = `#version 300 es
precision highp float;
in vec2 p;
out vec4 salida;
uniform float tiempo;
uniform float angulo;
uniform float carga;
uniform float fuerza;

const float TAU = 6.2831853;

// Brillo de una línea a distancia d: núcleo fino y halo que se apaga despacio.
float neon(float d, float grosor) { return grosor / (abs(d) + grosor * 0.45); }

mat2 girar(float a) { return mat2(cos(a), -sin(a), sin(a), cos(a)); }

float cuadrado(vec2 q, float lado) {
  vec2 d = abs(q) - lado;
  return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0);
}

void main() {
  float r = length(p);
  vec3 azul = vec3(0.12, 0.70, 1.0);
  vec3 luz = vec3(0.0);

  if (carga > 0.0) {
    // Mientras se carga, un arco que se va cerrando dice cuánto falta.
    float vuelta = fract(atan(p.x, -p.y) / TAU + 1.0);
    // Halo corto: uno largo dejaría ver el corte recto en los extremos del arco.
    luz += azul * neon(r - 0.8, 0.012) * exp(-abs(r - 0.8) * 14.0) * step(vuelta, carga);
  }

  if (fuerza > 0.0) {
    // Aparece creciendo, con un destello que se apaga.
    float escala = mix(0.55, 1.0, 1.0 - pow(1.0 - fuerza, 3.0));
    vec2 q = girar(angulo) * p / escala;
    float s = r / escala;
    float dentro = step(s, 1.0);

    float lineas = neon(s - 1.0, 0.012) + neon(s - 0.88, 0.007);
    lineas += neon(cuadrado(girar(tiempo * 0.5) * q, 0.60), 0.006) * step(s, 0.88);
    lineas += neon(cuadrado(girar(-tiempo * 0.5 + 0.785) * q, 0.60), 0.006) * step(s, 0.88);
    lineas += neon(s - 0.34 - 0.015 * sin(tiempo * 3.0), 0.006);

    // Marcas del anillo, que giran despacio.
    float a = abs(fract((atan(q.y, q.x) + tiempo * 0.35) / TAU * 48.0) - 0.5);
    lineas += 0.9 * smoothstep(0.045, 0.03, abs(s - 0.94)) * smoothstep(0.26, 0.20, a);

    // Una onda recorre el disco del centro al borde.
    float onda = fract(tiempo * 0.45);
    float pulso = exp(-pow((s - onda) * 9.0, 2.0)) * (1.0 - onda) * 0.35 * dentro;

    float destello = (1.0 - fuerza) * exp(-s * s * 2.0) * 1.2;
    luz += (azul * (lineas * 0.75 + pulso + 0.07 * dentro) + vec3(0.7, 0.9, 1.0) * destello) * fuerza;
    // Las líneas más intensas tiran a blanco, como un tubo encendido.
    luz += vec3(0.5) * smoothstep(1.0, 2.4, lineas) * fuerza;
  }
  // El halo llega a cero antes del borde del cuadrado, para que no se note el corte.
  salida = vec4(luz * smoothstep(1.7, 1.15, r), 1.0);
}`;

/** Dibuja la cámara a oscuras y suma encima la luz de cada hechizo. */
export class Luz {
  private readonly grafica: Grafica;
  private readonly fondo: WebGLProgram;
  private readonly escudo: WebGLProgram;
  private readonly datos: Record<string, WebGLUniformLocation | null>;

  constructor(private readonly lienzo: HTMLCanvasElement) {
    this.grafica = new Grafica(lienzo);
    const { gl } = this.grafica;
    this.fondo = this.grafica.programa(FONDO);
    this.escudo = this.grafica.programa(ESCUDO, CUADRADO);
    this.datos = Object.fromEntries(
      ['centro', 'medio', 'tiempo', 'angulo', 'carga', 'fuerza'].map((n) => [
        n,
        gl.getUniformLocation(this.escudo, n),
      ]),
    );
    // La luz se suma: donde se cruzan dos hechizos, brilla más.
    gl.blendFunc(gl.ONE, gl.ONE);
  }

  cargar(video: HTMLVideoElement): void {
    this.grafica.cargar(video);
  }

  /** `tiempo`, en segundos. */
  dibujar(escudos: readonly EscudoVisible[], tiempo: number): void {
    this.grafica.comprobar();
    const { gl } = this.grafica;
    const { datos } = this;
    gl.disable(gl.BLEND);
    gl.useProgram(this.fondo);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    gl.enable(gl.BLEND);
    gl.useProgram(this.escudo);
    gl.uniform1f(datos.tiempo!, tiempo);
    const aspecto = this.lienzo.width / this.lienzo.height;
    for (const e of escudos) {
      gl.uniform2f(datos.centro!, e.x, e.y);
      gl.uniform2f(datos.medio!, e.radio / aspecto, e.radio);
      gl.uniform1f(datos.angulo!, e.angulo);
      gl.uniform1f(datos.carga!, e.carga);
      gl.uniform1f(datos.fuerza!, e.fuerza);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
  }

  destruir(): void {
    this.grafica.destruir();
  }
}
