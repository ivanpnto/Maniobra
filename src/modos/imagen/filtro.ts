export interface Ajustes {
  /** De -1 a 1; 0 deja la imagen como está. */
  brillo: number;
  /** De -1 (gris) a 1; 0 deja la imagen como está. */
  saturacion: number;
}

const VERTICES = `#version 300 es
// Un solo triángulo que cubre toda la pantalla: no hace falta enviar geometría.
out vec2 uv;
void main() {
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  uv = vec2(p.x, 1.0 - p.y);
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

const COLOR = `#version 300 es
precision mediump float;
in vec2 uv;
out vec4 salida;
uniform sampler2D imagen;
uniform float brillo;
uniform float saturacion;
void main() {
  vec3 color = texture(imagen, uv).rgb;
  // Potencia de 2: subir y bajar lo mismo se percibe parecido, de la mitad al doble.
  color *= exp2(brillo);
  // Se aleja cada color de su gris, o se acerca. El ojo ve más claro el verde que el azul:
  // por eso el gris no es la media de los tres canales.
  float gris = dot(color, vec3(0.2126, 0.7152, 0.0722));
  color = mix(vec3(gris), color, 1.0 + saturacion * (saturacion > 0.0 ? 1.5 : 1.0));
  salida = vec4(color, 1.0);
}`;

/** Pasa cada imagen de la cámara por la tarjeta gráfica y aplica los ajustes a cada píxel. */
export class Filtro {
  private readonly gl: WebGL2RenderingContext;
  private readonly brillo: WebGLUniformLocation | null;
  private readonly saturacion: WebGLUniformLocation | null;

  constructor(private readonly lienzo: HTMLCanvasElement) {
    const gl = lienzo.getContext('webgl2', { alpha: false, antialias: false });
    if (!gl) throw new Error('Este navegador no tiene WebGL 2.');
    this.gl = gl;
    const programa = crearPrograma(gl);
    gl.useProgram(programa);
    this.brillo = gl.getUniformLocation(programa, 'brillo');
    this.saturacion = gl.getUniformLocation(programa, 'saturacion');

    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    // El tamaño del vídeo no es potencia de 2: sin mipmaps y sin repetir la textura.
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  }

  /** Sube a la gráfica la imagen actual. Es lo más caro: solo cuando la cámara da una nueva. */
  cargar(video: HTMLVideoElement): void {
    const { gl, lienzo } = this;
    if (lienzo.width !== video.videoWidth || lienzo.height !== video.videoHeight) {
      lienzo.width = video.videoWidth;
      lienzo.height = video.videoHeight;
      gl.viewport(0, 0, lienzo.width, lienzo.height);
    }
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, video);
  }

  dibujar(ajustes: Ajustes): void {
    const { gl } = this;
    // Al lanzar el error, la base cierra el modo y vuelve al menú con un aviso.
    if (gl.isContextLost()) throw new Error('La tarjeta gráfica ha dejado de responder.');
    gl.uniform1f(this.brillo, ajustes.brillo);
    gl.uniform1f(this.saturacion, ajustes.saturacion);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  /** El navegador limita cuántos contextos WebGL hay a la vez: se libera al salir. */
  destruir(): void {
    this.gl.getExtension('WEBGL_lose_context')?.loseContext();
  }
}

function crearPrograma(gl: WebGL2RenderingContext): WebGLProgram {
  const programa = gl.createProgram();
  for (const [tipo, codigo] of [
    [gl.VERTEX_SHADER, VERTICES],
    [gl.FRAGMENT_SHADER, COLOR],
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
