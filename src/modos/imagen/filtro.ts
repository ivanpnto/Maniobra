/** El orden coincide con los números que usa el shader; 0 es sin filtro. */
export const EFECTOS = ['comic', 'pixelado', 'termica'] as const;
export type Efecto = (typeof EFECTOS)[number];

export interface Ajustes {
  /** De -1 a 1; 0 deja la imagen como está. */
  brillo: number;
  /** De -1 (gris) a 1; 0 deja la imagen como está. */
  saturacion: number;
  efecto: Efecto | undefined;
  /** Dónde se ve el efecto. Sin marco, en toda la imagen. */
  marco: Marco | undefined;
}

/** Rectángulo de 0 a 1 respecto a la imagen, sin espejo. */
export interface Marco {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export const ORIGINAL: Ajustes = { brillo: 0, saturacion: 0, efecto: undefined, marco: undefined };

const VERTICES = `#version 300 es
// Un solo triángulo que cubre toda la pantalla: no hace falta enviar geometría.
out vec2 uv;
void main() {
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  uv = vec2(p.x, 1.0 - p.y);
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

const COLOR = `#version 300 es
precision highp float;
in vec2 uv;
out vec4 salida;
uniform sampler2D imagen;
uniform float brillo;
uniform float saturacion;
uniform int efecto;
uniform vec4 marco;

// El ojo ve más claro el verde que el azul: el gris no es la media de los tres canales.
float gris(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }

vec3 ajustar(vec3 color) {
  // Potencia de 2: hasta el doble hacia arriba y hasta un octavo hacia abajo.
  color *= exp2(brillo * (brillo > 0.0 ? 1.0 : 3.0));
  // Aleja cada color de su gris (hasta 4 veces) o lo acerca (hasta quedarse en gris).
  color = mix(vec3(gris(color)), color, 1.0 + saturacion * (saturacion > 0.0 ? 3.0 : 1.0));
  return clamp(color, 0.0, 1.0);
}

vec3 leer(vec2 p) { return ajustar(texture(imagen, p).rgb); }

vec3 comic(vec2 tamano) {
  vec2 d = tamano.x / 640.0 / tamano;
  vec3 a = leer(uv + d * vec2(-1, -1)), b = leer(uv + d * vec2(0, -1)), c = leer(uv + d * vec2(1, -1));
  vec3 e = leer(uv + d * vec2(-1, 0)), f = leer(uv), g = leer(uv + d * vec2(1, 0));
  vec3 h = leer(uv + d * vec2(-1, 1)), i = leer(uv + d * vec2(0, 1)), j = leer(uv + d * vec2(1, 1));

  // Sobel: cuánto cambia la luz en horizontal y en vertical. Donde cambia mucho hay un borde.
  float x = gris(c + 2.0 * g + j - a - 2.0 * e - h);
  float y = gris(h + 2.0 * i + j - a - 2.0 * b - c);
  float tinta = smoothstep(0.55, 1.1, length(vec2(x, y)));

  // Media de los vecinos, para que el ruido de la cámara no manche los colores planos.
  vec3 color = (a + b + c + e + f + g + h + i + j) / 9.0;
  float luz = gris(color);
  // Pocos niveles de luz, con un salto corto pero no instantáneo para que no parpadeen.
  float nivel = luz * 5.0;
  float plana = (floor(nivel) + smoothstep(0.4, 0.6, fract(nivel))) / 5.0;
  color *= plana / max(luz, 0.02);
  color = mix(vec3(gris(color)), color, 1.4);

  // Trama de puntos de imprenta en las zonas oscuras.
  vec2 celda = mat2(0.7071, -0.7071, 0.7071, 0.7071) * (uv * tamano) / (tamano.x / 160.0);
  float punto = length(fract(celda) - 0.5);
  float radio = 0.45 * (1.0 - smoothstep(0.1, 0.45, luz));
  color *= 1.0 - 0.55 * (1.0 - smoothstep(radio - 0.08, radio + 0.08, punto)) * step(0.02, radio);
  return mix(color, vec3(0.04), tinta);
}

vec3 pixelado(vec2 tamano) {
  vec2 bloque = tamano.x / 72.0 / tamano;
  vec2 esquina = floor(uv / bloque) * bloque;
  // Media de 16 puntos del bloque: con uno solo, los cuadros parpadearían por el ruido.
  vec3 suma = vec3(0.0);
  for (int i = 0; i < 16; i++) {
    suma += leer(esquina + bloque * (vec2(i % 4, i / 4) + 0.5) / 4.0);
  }
  return suma / 16.0;
}

// Simulada: una webcam no mide temperatura, así que lo claro se pinta como caliente.
vec3 termica(vec2 tamano) {
  vec2 d = tamano.x / 320.0 / tamano;
  vec3 suma = leer(uv) * 2.0 + leer(uv + d * vec2(1, 0)) + leer(uv - d * vec2(1, 0))
    + leer(uv + d * vec2(0, 1)) + leer(uv - d * vec2(0, 1));
  float t = gris(suma / 6.0) * 5.0;
  vec3 c = mix(vec3(0.02, 0.0, 0.10), vec3(0.16, 0.05, 0.60), clamp(t, 0.0, 1.0));
  c = mix(c, vec3(0.72, 0.08, 0.60), clamp(t - 1.0, 0.0, 1.0));
  c = mix(c, vec3(0.98, 0.35, 0.12), clamp(t - 2.0, 0.0, 1.0));
  c = mix(c, vec3(1.00, 0.82, 0.18), clamp(t - 3.0, 0.0, 1.0));
  return mix(c, vec3(1.0, 1.0, 0.92), clamp(t - 4.0, 0.0, 1.0));
}

void main() {
  // Los tamaños son fracciones del ancho: el efecto se ve igual con cualquier cámara.
  vec2 tamano = vec2(textureSize(imagen, 0));
  vec3 color;
  bool dentro = all(greaterThanEqual(uv, marco.xy)) && all(lessThanEqual(uv, marco.zw));
  if (!dentro) color = leer(uv);
  else if (efecto == 1) color = comic(tamano);
  else if (efecto == 2) color = pixelado(tamano);
  else if (efecto == 3) color = termica(tamano);
  else color = leer(uv);
  salida = vec4(color, 1.0);
}`;

/** Pasa cada imagen de la cámara por la tarjeta gráfica y aplica los ajustes a cada píxel. */
export class Filtro {
  private readonly gl: WebGL2RenderingContext;
  private readonly brillo: WebGLUniformLocation | null;
  private readonly saturacion: WebGLUniformLocation | null;
  private readonly efecto: WebGLUniformLocation | null;
  private readonly marco: WebGLUniformLocation | null;

  constructor(private readonly lienzo: HTMLCanvasElement) {
    const gl = lienzo.getContext('webgl2', { alpha: false, antialias: false });
    if (!gl) throw new Error('Este navegador no tiene WebGL 2.');
    this.gl = gl;
    const programa = crearPrograma(gl);
    gl.useProgram(programa);
    this.brillo = gl.getUniformLocation(programa, 'brillo');
    this.saturacion = gl.getUniformLocation(programa, 'saturacion');
    this.efecto = gl.getUniformLocation(programa, 'efecto');
    this.marco = gl.getUniformLocation(programa, 'marco');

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
    gl.uniform1i(this.efecto, ajustes.efecto ? EFECTOS.indexOf(ajustes.efecto) + 1 : 0);
    const { x0, y0, x1, y1 } = ajustes.marco ?? { x0: 0, y0: 0, x1: 1, y1: 1 };
    gl.uniform4f(this.marco, x0, y0, x1, y1);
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
