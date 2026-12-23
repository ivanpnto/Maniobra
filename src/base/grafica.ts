/** Un triángulo que cubre todo el lienzo: no hace falta enviar geometría. */
const PANTALLA = `#version 300 es
out vec2 uv;
void main() {
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  uv = vec2(p.x, 1.0 - p.y);
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

/** Nombres con los que se presentan los navegadores que dibujan con el procesador. */
const SIN_GRAFICA = /swiftshader|basic render|llvmpipe|softpipe|software/i;

/** Si el navegador no usa la tarjeta gráfica y lo calcula todo con el procesador. */
export function dibujaPorSoftware(): boolean {
  const gl = document.createElement('canvas').getContext('webgl2');
  if (!gl) return true;
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  const nombre = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  return SIN_GRAFICA.test(nombre);
}

/** Texto para el usuario si los modos van a ir mal en este navegador; vacío si todo está bien. */
export function avisoGrafica(): string {
  if (!document.createElement('canvas').getContext('webgl2')) {
    return 'Este navegador no puede usar WebGL 2 y los modos no se abrirán. Prueba con Edge o Chrome actualizados.';
  }
  return dibujaPorSoftware()
    ? 'Este navegador no está usando la tarjeta gráfica y todo irá lento. Activa la aceleración por hardware en sus ajustes o prueba con otro.'
    : '';
}

/** Lo que comparten los modos que dibujan con WebGL: el vídeo como textura y los shaders. */
export class Grafica {
  readonly gl: WebGL2RenderingContext;

  constructor(private readonly lienzo: HTMLCanvasElement) {
    const gl = lienzo.getContext('webgl2', { alpha: false, antialias: false });
    if (!gl) throw new Error('Este navegador no tiene WebGL 2.');
    this.gl = gl;
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    // El tamaño del vídeo no es potencia de 2: sin mipmaps y sin repetir la textura.
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  }

  /** Compila un shader de color. Sin `vertices`, cubre todo el lienzo y recibe `uv`. */
  programa(color: string, vertices = PANTALLA): WebGLProgram {
    const { gl } = this;
    const programa = gl.createProgram();
    for (const [tipo, codigo] of [
      [gl.VERTEX_SHADER, vertices],
      [gl.FRAGMENT_SHADER, color],
    ] as const) {
      const shader = gl.createShader(tipo)!;
      gl.shaderSource(shader, codigo);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
        throw new Error(`Shader no válido: ${gl.getShaderInfoLog(shader)}`);
      }
      gl.attachShader(programa, shader);
    }
    gl.linkProgram(programa);
    if (!gl.getProgramParameter(programa, gl.LINK_STATUS)) {
      throw new Error(`Programa no válido: ${gl.getProgramInfoLog(programa)}`);
    }
    return programa;
  }

  /**
   * Sube a la gráfica la imagen actual. Es lo más caro: solo cuando la cámara da una nueva.
   * `escala` reduce el lienzo, no la imagen de la cámara.
   */
  cargar(video: HTMLVideoElement, escala = 1): void {
    const { gl, lienzo } = this;
    const ancho = Math.round(video.videoWidth * escala);
    const alto = Math.round(video.videoHeight * escala);
    if (lienzo.width !== ancho || lienzo.height !== alto) {
      lienzo.width = ancho;
      lienzo.height = alto;
      gl.viewport(0, 0, lienzo.width, lienzo.height);
    }
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, video);
  }

  /** Al lanzar el error, la base cierra el modo y vuelve al menú con un aviso. */
  comprobar(): void {
    if (this.gl.isContextLost()) throw new Error('La tarjeta gráfica ha dejado de responder.');
  }

  /** El navegador limita cuántos contextos WebGL hay a la vez: se libera al salir. */
  destruir(): void {
    this.gl.getExtension('WEBGL_lose_context')?.loseContext();
  }
}
