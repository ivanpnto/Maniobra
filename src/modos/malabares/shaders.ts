export const FONDO = `#version 300 es
precision mediump float;
in vec2 uv;
out vec4 salida;
uniform sampler2D imagen;
void main() { salida = vec4(texture(imagen, uv).rgb, 1.0); }`;

/** Un cuadrado alrededor de la pelota, con sitio para la estela. p se mide en radios. */
export const CUADRADO = `#version 300 es
uniform vec2 centro;
uniform vec2 medio;
uniform float borde;
out vec2 p;
void main() {
  p = (vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.0 - 1.0) * borde;
  vec2 lugar = centro + p * medio;
  gl_Position = vec4(lugar.x * 2.0 - 1.0, 1.0 - lugar.y * 2.0, 0.0, 1.0);
}`;

export const PELOTA = `#version 300 es
precision highp float;
in vec2 p;
out vec4 salida;
uniform vec3 color;
// Lo recorrido en la última décima de segundo, en radios.
uniform vec2 estela;
uniform vec2 giros;
uniform float opacidad;

void main() {
  float r = length(p);
  float suave = fwidth(r);

  // Estela: se estrecha y se apaga hacia atrás.
  float t = clamp(dot(p, -estela) / max(dot(estela, estela), 0.0001), 0.0, 1.0);
  float ancho = 0.9 * (1.0 - t);
  float cola = smoothstep(ancho, ancho * 0.4, length(p + estela * t)) * (1.0 - t)
    * smoothstep(0.3, 1.5, length(estela)) * 0.55;
  // Sombra suave hacia abajo: separa la pelota de la imagen.
  float sombra = 0.38 * smoothstep(1.45, 0.6, length(p - vec2(0.0, 0.22)));
  float alfa = max(cola, sombra);
  vec3 tono = color * cola / max(alfa, 0.001);

  if (r < 1.0 + suave) {
    vec3 n = vec3(p, -sqrt(max(0.0, 1.0 - r * r)));
    // El dibujo gira con la pelota; la luz se queda quieta.
    float c = cos(giros.x), s = sin(giros.x);
    vec3 q = vec3(c * n.x + s * n.y, -s * n.x + c * n.y, n.z);
    c = cos(giros.y); s = sin(giros.y);
    q = vec3(q.x, c * q.y + s * q.z, -s * q.y + c * q.z);

    float gajo = atan(q.z, q.x) / 6.2831853 * 6.0;
    float junta = abs(fract(gajo) - 0.5);
    float claro = step(0.5, fract(gajo * 0.5));
    vec3 base = mix(color, vec3(0.96, 0.93, 0.86), claro);
    base = mix(base, color * 0.75, smoothstep(0.93, 0.95, abs(q.y)));
    base *= 1.0 - 0.35 * smoothstep(0.47, 0.5, junta) * step(abs(q.y), 0.94);

    float luz = clamp((dot(n, normalize(vec3(-0.45, -0.75, -0.6))) + 0.35) / 1.35, 0.0, 1.0);
    float brillo = pow(clamp(dot(reflect(vec3(0, 0, 1), n), normalize(vec3(-0.45, -0.75, -0.6))), 0.0, 1.0), 30.0);
    vec3 pelota = base * (0.28 + 0.85 * luz) + brillo * 0.45;
    pelota += color * 0.18 * pow(r, 4.0);
    float dentro = smoothstep(1.0 + suave, 1.0 - suave, r);
    tono = mix(tono, pelota, dentro);
    alfa = mix(alfa, 1.0, dentro);
  }
  salida = vec4(tono, 1.0) * alfa * opacidad;
}`;
