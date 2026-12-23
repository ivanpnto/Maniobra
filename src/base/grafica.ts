/** A triangle that covers the whole canvas: there is no need to send geometry. */
const PANTALLA = `#version 300 es
out vec2 uv;
void main() {
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  uv = vec2(p.x, 1.0 - p.y);
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

/** Names reported by browsers that draw with the CPU. */
const SIN_GRAFICA = /swiftshader|basic render|llvmpipe|softpipe|software/i;

/** Whether the browser ignores the graphics card and computes everything on the CPU. */
export function dibujaPorSoftware(): boolean {
  const gl = document.createElement('canvas').getContext('webgl2');
  if (!gl) return true;
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  const nombre = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  return SIN_GRAFICA.test(nombre);
}

/** Text for the user if the modes will run badly in this browser; empty if all is well. */
export function avisoGrafica(): string {
  if (!document.createElement('canvas').getContext('webgl2')) {
    return 'Este navegador no puede usar WebGL 2 y los modos no se abrirán. Prueba con Edge o Chrome actualizados.';
  }
  return dibujaPorSoftware()
    ? 'Este navegador no está usando la tarjeta gráfica y todo irá lento. Activa la aceleración por hardware en sus ajustes o prueba con otro.'
    : '';
}

/** What the modes that draw with WebGL share: the video as a texture and the shaders. */
export class Grafica {
  readonly gl: WebGL2RenderingContext;

  constructor(private readonly lienzo: HTMLCanvasElement) {
    const gl = lienzo.getContext('webgl2', { alpha: false, antialias: false });
    if (!gl) throw new Error('Este navegador no tiene WebGL 2.');
    this.gl = gl;
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    // The video size is not a power of 2: no mipmaps and no texture repeat.
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  }

  /** Compiles a color shader. Without `vertices`, it covers the whole canvas and receives `uv`. */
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
   * Uploads the current image to the GPU. It is the costliest step: only on new camera images.
   * `escala` shrinks the canvas, not the camera image.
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

  /** When this throws, the base closes the mode and returns to the menu with a notice. */
  comprobar(): void {
    if (this.gl.isContextLost()) throw new Error('La tarjeta gráfica ha dejado de responder.');
  }

  /** The browser limits how many WebGL contexts can exist at once: it is released on exit. */
  destruir(): void {
    this.gl.getExtension('WEBGL_lose_context')?.loseContext();
  }
}
