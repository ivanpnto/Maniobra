/**
 * The simulation stores the image like the camera: `uv` goes from 0 to 1, with y downwards and
 * not mirrored. Velocities are in image heights per second.
 */
export const VERTICES = `#version 300 es
out vec2 uv;
void main() {
  uv = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position = vec4(uv * 2.0 - 1.0, 0.0, 1.0);
}`;

const CABECERA = `#version 300 es
precision highp float;
precision highp sampler2D;
in vec2 uv;
out vec4 color;
uniform float aspecto;
uniform vec2 celda;
`;

/** Each point looks for where its current content came from. This makes it stable at any step. */
export const ARRASTRAR = `${CABECERA}
uniform sampler2D campo, velocidad;
uniform float dt, queda, caida;
void main() {
  vec2 v = texture(velocidad, uv).xy;
  // While erasing, each column falls at its own pace and leaves drips.
  float x = uv.x * aspecto;
  v.y += caida * (1.0 + 0.2 * sin(x * 7.0) + 0.12 * sin(x * 17.0 + 1.3));
  vec2 origen = uv - dt * v / vec2(aspecto, 1.0);
  // Clean canvas comes in from the top.
  color = caida > 0.0 && origen.y < 0.0 ? vec4(0.0) : texture(campo, origen) * queda;
}`;

/**
 * A brushstroke: the segment between two fingertip positions. Without it, a fast gesture would
 * leave dots. The opacity says how much it replaces what is underneath.
 */
export const TRAZO = `${CABECERA}
uniform vec4 tramo, valor;
uniform float radio, fuerza;
void main() {
  vec2 p = uv * vec2(aspecto, 1.0) - tramo.xy;
  vec2 d = tramo.zw - tramo.xy;
  float cerca = length(p - d * clamp(dot(p, d) / max(dot(d, d), 1e-8), 0.0, 1.0)) / radio;
  color = vec4(valor.rgb, exp(-cerca * cerca) * fuerza);
}`;

export const ROTACION = `${CABECERA}
uniform sampler2D velocidad;
void main() {
  float izq = texture(velocidad, uv - vec2(celda.x, 0.0)).y;
  float der = texture(velocidad, uv + vec2(celda.x, 0.0)).y;
  float arr = texture(velocidad, uv - vec2(0.0, celda.y)).x;
  float aba = texture(velocidad, uv + vec2(0.0, celda.y)).x;
  color = vec4((der - izq - aba + arr) * 0.5, 0.0, 0.0, 1.0);
}`;

/** The grid wipes out small swirls. Here they get part of their strength back. */
export const REMOLINOS = `${CABECERA}
uniform sampler2D velocidad, rotacion;
uniform float dt, fuerza, cuajo;
void main() {
  float izq = abs(texture(rotacion, uv - vec2(celda.x, 0.0)).x);
  float der = abs(texture(rotacion, uv + vec2(celda.x, 0.0)).x);
  float arr = abs(texture(rotacion, uv - vec2(0.0, celda.y)).x);
  float aba = abs(texture(rotacion, uv + vec2(0.0, celda.y)).x);
  vec2 f = vec2(aba - arr, izq - der);
  f *= texture(rotacion, uv).x * fuerza * dt / (length(f) + 1e-4);
  vec2 v = texture(velocidad, uv).xy;
  // Almost still, it gets no extra strength: otherwise the drawing would simmer and never settle.
  v += f * smoothstep(0.02, 0.15, length(v));
  // Thick paint does not flow with a small push: below it, it sets completely.
  color = vec4(v * max(0.0, 1.0 - cuajo * dt / max(length(v), 1e-5)), 0.0, 1.0);
}`;

/** How much enters or leaves each cell. At the edges it bounces: the paint does not escape. */
export const DIVERGENCIA = `${CABECERA}
uniform sampler2D velocidad;
void main() {
  vec2 v = texture(velocidad, uv).xy;
  float izq = uv.x < celda.x ? -v.x : texture(velocidad, uv - vec2(celda.x, 0.0)).x;
  float der = uv.x > 1.0 - celda.x ? -v.x : texture(velocidad, uv + vec2(celda.x, 0.0)).x;
  float arr = uv.y < celda.y ? -v.y : texture(velocidad, uv - vec2(0.0, celda.y)).y;
  float aba = uv.y > 1.0 - celda.y ? -v.y : texture(velocidad, uv + vec2(0.0, celda.y)).y;
  color = vec4((der - izq + aba - arr) * 0.5, 0.0, 0.0, 1.0);
}`;

/** One pass of the pressure computation. Each brings it a little closer to the right one. */
export const PRESION = `${CABECERA}
uniform sampler2D presion, divergencia;
void main() {
  float suma = texture(presion, uv - vec2(celda.x, 0.0)).x
    + texture(presion, uv + vec2(celda.x, 0.0)).x
    + texture(presion, uv - vec2(0.0, celda.y)).x
    + texture(presion, uv + vec2(0.0, celda.y)).x;
  color = vec4((suma - texture(divergencia, uv).x) * 0.25, 0.0, 0.0, 1.0);
}`;

/** Subtracts the pressure: the fluid no longer compresses, and when pushed it parts and swirls. */
export const CORREGIR = `${CABECERA}
uniform sampler2D velocidad, presion;
void main() {
  vec2 cuesta = vec2(
    texture(presion, uv + vec2(celda.x, 0.0)).x - texture(presion, uv - vec2(celda.x, 0.0)).x,
    texture(presion, uv + vec2(0.0, celda.y)).x - texture(presion, uv - vec2(0.0, celda.y)).x);
  color = vec4(texture(velocidad, uv).xy - 0.5 * cuesta, 0.0, 1.0);
}`;

/** The amount of paint acts as height: relief, shine and shadow come from it. */
export const ACABADO = `${CABECERA}
uniform sampler2D video, pintura;
uniform vec3 yemas[10];
uniform vec3 tonos[10];
uniform vec4 punos;
uniform float avance, limpio;
float altura(vec2 p) {
  vec4 t = texture(pintura, p);
  return smoothstep(0.12, 0.75, t.a) + 0.22 * t.a
    + 0.1 * dot(t.rgb / max(t.a, 0.05), vec3(0.5, 0.3, 0.2));
}
vec3 relieve(vec4 t) {
  vec2 e = 0.0022 / vec2(aspecto, 1.0);
  // The screen mirrors the image: light is computed already mirrored so it comes from the left.
  vec3 n = normalize(vec3(
    altura(uv + vec2(e.x, 0.0)) - altura(uv - vec2(e.x, 0.0)),
    altura(uv + vec2(0.0, e.y)) - altura(uv - vec2(0.0, e.y)),
    0.17));
  vec3 luz = normalize(vec3(-0.5, 0.7, 0.75));
  vec3 relleno = normalize(vec3(0.7, 0.3, 0.5));
  vec3 c = t.rgb / max(t.a, 0.02);
  return c * (0.38 + 0.72 * max(dot(n, luz), 0.0))
    + 0.85 * pow(max(reflect(-luz, n).z, 0.0), 38.0)
    + 0.12 * pow(max(reflect(-relleno, n).z, 0.0), 14.0);
}
void main() {
  vec4 t = texture(pintura, uv);
  vec3 fondo = mix(texture(video, uv).rgb * 0.72, vec3(0.95, 0.93, 0.89), limpio);
  float sombra = smoothstep(0.12, 0.45, texture(pintura, uv + vec2(0.006, -0.012)).a);
  vec3 c = fondo * (1.0 - 0.5 * sombra);
  // Without paint there is no relief to compute, and at first almost all the canvas is empty.
  if (t.a > 0.16) c = mix(c, relieve(t), smoothstep(0.16, 0.24, t.a));
  // The paint covers the hands: a dot per fingertip shows where it is and if it paints.
  for (int i = 0; i < 10; i++) {
    if (yemas[i].z <= 0.0) continue;
    float d = length((uv - yemas[i].xy) * vec2(aspecto, 1.0));
    float r = yemas[i].z;
    c = mix(c, vec3(1.0), smoothstep(r + 0.0015, r, d));
    c = mix(c, tonos[i], smoothstep(r - 0.003, r - 0.0045, d));
  }
  // A ring closing around each fist warns that the drawing is about to be erased.
  for (int i = 0; i < 2 && avance > 0.0; i++) {
    vec2 d = uv * vec2(aspecto, 1.0) - (i == 0 ? punos.xy : punos.zw);
    float vuelta = atan(-d.x, -d.y) / 6.2832;
    float aro = smoothstep(0.007, 0.005, abs(length(d) - 0.12));
    c = mix(c, vec3(1.0), aro * (fract(vuelta) < avance ? 1.0 : 0.25));
  }
  color = vec4(c, 1.0);
}`;
