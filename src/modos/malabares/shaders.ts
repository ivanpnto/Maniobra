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

/** Como en un dibujo animado: colores planos, contorno grueso y se estira al moverse. */
export const PELOTA = `#version 300 es
precision highp float;
in vec2 p;
out vec4 salida;
uniform vec3 color;
// Lo recorrido en la última décima de segundo, en radios.
uniform vec2 estela;
// Lo que se ensancha al cogerla; negativo si se estira hacia arriba.
uniform float aplaste;
uniform float opacidad;

float circulo(vec2 q, float radio) {
  float r = length(q);
  float suave = fwidth(r);
  return smoothstep(radio + suave, radio - suave, r);
}

void main() {
  float recorrido = length(estela);

  // Estela: se estrecha y se apaga hacia atrás.
  float t = clamp(dot(p, -estela) / max(recorrido * recorrido, 0.0001), 0.0, 1.0);
  float cola = circulo(p + estela * t, 0.95 * (1.0 - t)) * (1.0 - t) * 0.6
    * smoothstep(0.3, 1.5, recorrido);

  // Se alarga en la dirección en que va y adelgaza lo mismo: parece que conserva el volumen.
  vec2 rumbo = recorrido > 0.01 ? estela / recorrido : vec2(1.0, 0.0);
  float k = 1.0 + 0.22 * smoothstep(0.5, 2.5, recorrido) + aplaste;
  vec2 q = vec2(dot(p, rumbo) / k, dot(p, vec2(-rumbo.y, rumbo.x)) * k);

  vec3 tinta = vec3(0.09, 0.08, 0.10);
  vec3 plano = mix(color * 0.70, color, circulo(p - vec2(-0.12, -0.16), 0.86));
  plano = mix(plano, min(color * 1.2 + 0.14, 1.0), circulo(p - vec2(-0.22, -0.28), 0.42));
  plano = mix(plano, vec3(1.0), circulo((p - vec2(-0.42, -0.48)) * vec2(1.0, 1.5), 0.17));
  plano = mix(tinta, plano, circulo(q, 0.96));
  float pelota = circulo(q, 1.16);

  // Color ya multiplicado por su opacidad: así el borde no arrastra un cerco de otro tono.
  vec3 suma = plano * pelota + color * cola * (1.0 - pelota);
  salida = vec4(suma, pelota + cola * (1.0 - pelota)) * opacidad;
}`;
