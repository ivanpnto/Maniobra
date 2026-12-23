/** How many lights can light the scene at once: two flames or a bolt, and several bullets. */
export const LUCES = 6;

export const FONDO = `#version 300 es
precision mediump float;
in vec2 uv;
out vec4 salida;
uniform sampler2D imagen;
uniform float aspecto;
// Position and range of each light, and its color already multiplied by the intensity.
uniform vec3 luces[${LUCES}];
uniform vec3 tonos[${LUCES}];
void main() {
  vec3 color = texture(imagen, uv).rgb;
  // The camera, darker: the light of the spells needs contrast.
  vec3 total = vec3(0.42);
  for (int i = 0; i < ${LUCES}; i++) {
    vec2 d = (uv - luces[i].xy) * vec2(aspecto, 1.0) / luces[i].z;
    total += tonos[i] * exp(-dot(d, d));
  }
  salida = vec4(color * total, 1.0);
}`;

/** A quad around the spell: only the pixels it can light are computed. */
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

/** Like CUADRADO, but stretched and rotated between two points. p is measured from point a. */
export const FRANJA = `#version 300 es
uniform vec2 a;
uniform vec2 b;
uniform float aspecto;
uniform float grosor;
uniform float borde;
out vec2 p;
void main() {
  vec2 escala = vec2(aspecto, 1.0) / grosor;
  vec2 ab = (b - a) * escala;
  float largo = max(length(ab), 0.001);
  // With both points together there is no direction, and without it nothing would be seen.
  vec2 eje = largo > 0.001 ? ab / largo : vec2(1.0, 0.0);
  p = vec2(float(gl_VertexID & 1) * (largo + 2.0 * borde) - borde,
    (float(gl_VertexID >> 1) * 2.0 - 1.0) * borde);
  vec2 lugar = a + (eje * p.x + vec2(-eje.y, eje.x) * p.y) / escala;
  gl_Position = vec4(lugar.x * 2.0 - 1.0, 1.0 - lugar.y * 2.0, 0.0, 1.0);
}`;

const COMUN = `#version 300 es
precision highp float;
in vec2 p;
out vec4 salida;
uniform float borde;
uniform float tiempo;
uniform float carga;
uniform float fuerza;
const float TAU = 6.2831853;

// Brightness of a line at distance d: thin core and a halo that fades slowly.
float neon(float d, float grosor) { return grosor / (abs(d) + grosor * 0.45); }
mat2 girar(float a) { return mat2(cos(a), -sin(a), sin(a), cos(a)); }
// Progress of one part of the animation, which runs from a to b.
float tramo(float a, float b) { return smoothstep(a, b, fuerza); }
`;

const RUIDO = `
float azar(vec2 q) { return fract(sin(dot(q, vec2(127.1, 311.7))) * 43758.5453); }
float ruido(vec2 q) {
  vec2 i = floor(q), f = fract(q);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(azar(i), azar(i + vec2(1, 0)), f.x),
    mix(azar(i + vec2(0, 1)), azar(i + vec2(1, 1)), f.x), f.y);
}
`;

export const ESCUDO = `${COMUN}
uniform float angulo;
uniform float golpe;
uniform float anguloGolpe;

float cuadrado(vec2 q, float lado) {
  vec2 d = abs(q) - lado;
  return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0);
}

void main() {
  float r = length(p);
  vec3 azul = vec3(0.12, 0.70, 1.0);
  vec3 luz = vec3(0.0);

  if (carga > 0.0) {
    // Energy gathers in the center: rings closing on a point that glows brighter and brighter.
    float cierre = fract(tiempo * 2.2);
    luz += azul * neon(r - mix(0.55, 0.08, cierre), 0.008) * cierre * carga * 0.6 * exp(-r * 2.5);
    luz += mix(azul, vec3(1.0), 0.5) * exp(-r * r / (0.004 + 0.016 * carga)) * carga;
  }

  if (fuerza > 0.0) {
    // 1. The ring leaves the center of the hand, overshoots a little and returns to its size.
    float t = tramo(0.0, 0.62);
    float escala = max(0.02, t + 0.16 * sin(t * 3.14159) * t);
    vec2 q = girar(angulo) * p / escala;
    float s = r / escala;
    // A hit makes the shield ripple, mostly where it landed.
    float cerca = exp(-1.6 * distance(p, vec2(cos(anguloGolpe), sin(anguloGolpe))));
    s += golpe * golpe * 0.13 * (0.25 + cerca) * sin(tiempo * 60.0 - r * 11.0);
    float dentro = smoothstep(1.02, 0.98, s);
    float lineas = neon(s - 1.0, 0.012) + neon(s - 0.88, 0.007) * tramo(0.2, 0.5);

    // 2. The squares open spinning fast, and then carry on slowly.
    float abre = tramo(0.25, 0.8);
    float giro = tiempo * 0.5 + (1.0 - abre) * 5.0;
    float lado = 0.60 * abre + 0.001;
    float interior = step(s, 0.88) * abre;
    lineas += neon(cuadrado(girar(giro) * q, lado), 0.006) * interior;
    lineas += neon(cuadrado(girar(0.785 - giro) * q, lado), 0.006) * interior;
    lineas += neon(s - 0.34 * abre - 0.015 * sin(tiempo * 3.0), 0.006) * abre;

    // 3. The marks on the ring light up one after another.
    float vuelta = fract((atan(q.y, q.x) + tiempo * 0.35) / TAU + 1.0);
    float marca = abs(fract(vuelta * 48.0) - 0.5);
    lineas += 0.9 * smoothstep(0.045, 0.03, abs(s - 0.94)) * smoothstep(0.26, 0.20, marca)
      * step(vuelta, tramo(0.45, 1.0) * 1.01);

    // On reaching its size, it releases a wave outwards.
    float choque = tramo(0.55, 1.0);
    float expansion = neon(r - mix(1.0, 1.6, choque), 0.012) * (1.0 - choque) * step(0.001, choque);

    // Once deployed, a pulse runs across the disc from the center to the edge.
    float onda = fract(tiempo * 0.45);
    float pulso = exp(-pow((s - onda) * 9.0, 2.0)) * (1.0 - onda) * 0.35 * dentro * tramo(0.8, 1.0);
    float destello = (1.0 - t) * exp(-r * r * 9.0) * 1.6 * tramo(0.0, 0.1);

    luz += azul * (lineas * 0.75 + pulso + 0.07 * dentro + expansion * 0.8) * tramo(0.0, 0.12);
    luz += vec3(0.7, 0.9, 1.0) * destello;
    luz += vec3(0.25, 1.0, 0.7) * golpe * cerca * cerca * (0.5 * dentro + lineas * 0.5);
    // The strongest lines tend to white, like a lit tube.
    luz += vec3(0.5) * smoothstep(1.0, 2.4, lineas) * tramo(0.0, 0.12);
  }
  // The halo reaches zero before the edge of the quad, so that the cut is not visible.
  salida = vec4(luz * smoothstep(borde, borde * 0.7, r), 1.0);
}`;

export const FUEGO = `${COMUN}${RUIDO}uniform float viento;
uniform float semilla;


// Approximate distance to the outline of a flame with its base at y = 0 and its tip at y = 1.
float contorno(vec2 q, float fase) {
  float alto = clamp(q.y, 0.0, 1.0);
  // Rising noise: the flame is still at the bottom and stirs at the top.
  float baile = (ruido(vec2(q.y * 2.4 - tiempo * 2.6, fase)) - 0.5) * 0.62 * alto;
  baile += (ruido(vec2(q.y * 6.0 - tiempo * 5.0, fase + 9.0)) - 0.5) * 0.20 * alto;
  // Round base and sharp tip.
  float base = 1.0 - min(alto / 0.32, 1.0);
  float ancho = 0.42 * pow(1.0 - alto, 0.85) * sqrt(1.0 - base * base);
  float d = abs(q.x - baile) - ancho;
  return max(d, max(-q.y, q.y - 1.0));
}

// Sparks: one point per column that rises and fades.
float chispas(vec2 q, float altura) {
  float suma = 0.0;
  for (int i = 0; i < 9; i++) {
    float n = float(i) + semilla;
    float vida = fract(tiempo * (0.45 + 0.4 * azar(vec2(n, 1.0))) + azar(vec2(n, 2.0)));
    vec2 c = vec2((azar(vec2(n, 3.0)) - 0.5) * 1.1 + 0.18 * sin(vida * 7.0 + n), vida * altura);
    float d = length(q - c);
    suma += 0.012 / (d + 0.008) * exp(-d * 9.0) * (1.0 - vida) * smoothstep(0.0, 0.1, vida);
  }
  return suma;
}

void main() {
  vec3 naranja = vec3(1.0, 0.36, 0.08);
  vec3 luz = vec3(0.0);
  vec2 q = vec2(p.x, -p.y);
  float r = length(p);

  if (carga > 0.0) {
    // Threads of energy escaping from the fist, longer the more charged it is.
    vec2 hacia = p / max(r, 0.001);
    float hilos = 0.0;
    for (int i = 0; i < 3; i++) {
      float n = float(i) * 5.0 + semilla;
      // Noise over the direction and not the angle, which jumps on completing the turn.
      float onda = ruido(hacia * 2.2 + vec2(n, tiempo * 1.7)) + ruido(hacia * 4.0 + vec2(tiempo * 1.3, n));
      hilos += neon(r - 0.62 - (onda - 0.75) * (0.3 + 0.6 * carga), 0.010);
    }
    float temblor = 0.85 + 0.15 * sin(tiempo * 23.0);
    luz += naranja * hilos * 0.34 * carga * exp(-max(0.0, r - 0.9) * 2.2);
    luz += naranja * exp(-r * r * 1.6) * 0.55 * carga * carga * temblor;
    luz += vec3(1.0, 0.6, 0.25) * chispas(q + vec2(0.0, 0.3), 1.0 + 0.8 * carga) * carga;
  }

  if (fuerza > 0.0) {
    // On going out it shrinks towards the hand; the brightness only drops at the end.
    float tam = mix(0.15, 1.0, fuerza * fuerza * (3.0 - 2.0 * fuerza));
    vec2 f = (q + vec2(0.0, 0.25)) / (vec2(1.6, 2.6) * tam);
    // The wind bends the tip more than the base.
    f.x -= viento * f.y * f.y * 0.9;
    float titila = 0.88 + 0.12 * ruido(vec2(tiempo * 9.0, semilla));

    float fuera = contorno(f, semilla);
    float medio = contorno(f / 0.72, semilla + 3.0);
    float nucleo = contorno(f / 0.42, semilla + 6.0);
    float lineas = neon(fuera, 0.012) * exp(-max(0.0, fuera) * 5.0);
    lineas += 0.8 * neon(medio, 0.012) * exp(-abs(medio) * 7.0);

    luz += naranja * (lineas * 0.7 + 0.16 * smoothstep(0.05, -0.15, fuera)) * titila * smoothstep(0.0, 0.25, fuerza);
    luz += vec3(1.0, 0.62, 0.18) * smoothstep(0.03, -0.12, medio) * vec3(1.0, 0.7, 0.6) * 0.20 * fuerza;
    luz += vec3(1.0, 0.72, 0.40) * smoothstep(0.08, -0.22, nucleo) * 0.7 * titila * fuerza;
    luz += vec3(0.45, 0.35, 0.2) * smoothstep(1.0, 2.2, lineas) * fuerza;
    luz += naranja * exp(-dot(f - vec2(0.0, 0.35), f - vec2(0.0, 0.35)) * 3.5) * 0.22 * titila * fuerza;
    luz += vec3(1.0, 0.6, 0.25) * chispas(q, 2.9) * fuerza;
  }
  salida = vec4(luz * smoothstep(borde, borde * 0.75, r), 1.0);
}`;

export const RAYO = `#version 300 es
precision highp float;
in vec2 p;
out vec4 salida;
uniform vec2 a;
uniform vec2 b;
uniform float aspecto;
uniform float grosor;
uniform float borde;
uniform float tiempo;
uniform float fuerza;
uniform float saltando;
${RUIDO}
float neon(float d, float grosor) { return grosor / (abs(d) + grosor * 0.45); }

// Large and small kinks: the sum of several noises gives the zigzag.
float quiebro(float x, float n) {
  return (ruido(vec2(x * 1.3, n)) - 0.5) * 0.9 + (ruido(vec2(x * 3.7, n + 5.0)) - 0.5) * 0.45
    + (ruido(vec2(x * 11.0, n + 11.0)) - 0.5) * 0.16;
}

void main() {
  float largo = max(length((b - a) * vec2(aspecto, 1.0)) / grosor, 0.001);
  vec3 violeta = vec3(0.58, 0.26, 1.0);
  float x = p.x;
  // Bolts are born at the fingers: there they all go through the same point.
  float medio = clamp(min(x, largo - x), 0.0, 1.0);
  float amplitud = min(largo * 0.35, 1.0) * smoothstep(0.0, 0.9, medio);
  // It leaves both hands at once and meets in the center.
  float alcance = saltando > 0.5 ? fuerza : 1.0;
  float llega = smoothstep(0.0, 0.15, alcance * largo * 0.5 + 0.15 - min(x, largo - x));
  float dentro = step(0.0, x) * step(x, largo) * llega;
  // The more it stretches, the weaker and more nervous.
  float tension = clamp(largo / 9.0, 0.0, 1.0);

  float luz = 0.0;
  for (int i = 0; i < 4; i++) {
    float n = float(i) * 17.0;
    // Each branch changes shape in jumps, and twists a little between them.
    float salto = floor(tiempo * (9.0 + 3.0 * float(i)) + n);
    float forma = quiebro(x, salto * 3.1 + n + tiempo * 1.5);
    float principal = i == 0 ? 1.0 : 0.30;
    float vivo = i == 0 ? 1.0 : step(0.35, azar(vec2(salto, n)));
    float d = p.y - forma * amplitud * (i == 0 ? 0.7 : 1.3);
    // The halo fades early: otherwise it would look cut off at the ends.
    luz += neon(d, i == 0 ? 0.022 : 0.009) * exp(-abs(d) * 6.0) * principal * vivo;
  }
  float parpadeo = 1.0 - (0.15 + 0.35 * tension) * azar(vec2(floor(tiempo * 24.0), 3.0));
  float brillo = saltando > 0.5 ? 1.0 : fuerza * fuerza;
  luz *= dentro * parpadeo * brillo;

  // A point of energy at each pinch.
  float da = length(p), db = length(p - vec2(largo, 0.0));
  float puntas = (exp(-da * da * 28.0) + exp(-db * db * 28.0)) * 1.2
    + 0.05 / (da + 0.06) * exp(-da * 3.0) + 0.05 / (db + 0.06) * exp(-db * 3.0);
  puntas *= brillo * parpadeo * min(fuerza * 3.0, 1.0);

  vec3 color = violeta * (luz * 0.8 + puntas) + vec3(0.75) * smoothstep(0.9, 2.0, luz)
    + vec3(0.6) * smoothstep(0.7, 1.4, puntas);
  float corte = smoothstep(borde, borde * 0.6, abs(p.y));
  salida = vec4(color * corte, 1.0);
}`;

export const BALA = `#version 300 es
precision highp float;
in vec2 p;
out vec4 salida;
uniform vec2 a;
uniform vec2 b;
uniform float aspecto;
uniform float grosor;
uniform float borde;
uniform float tiempo;
uniform float fuerza;
uniform float cabeza;
${RUIDO}
void main() {
  float largo = length((b - a) * vec2(aspecto, 1.0)) / grosor;
  vec3 verde = vec3(0.12, 1.0, 0.32);
  // 0 at the end of the trail and 1 at the head.
  float t = clamp(p.x / max(largo, 0.001), 0.0, 1.0);
  float temblor = (ruido(vec2(p.x * 2.0 - tiempo * 30.0, 4.0)) - 0.5) * 0.35 * (1.0 - t);
  float ancho = 0.02 + 0.16 * t * t;
  float d = abs(p.y + temblor);
  float dentro = step(0.0, p.x) * step(p.x, largo) * step(0.01, largo);
  float estela = (ancho / (d + ancho * 0.5) * exp(-d * 4.0)) * t * t * dentro;

  float r = length(p - vec2(largo, 0.0));
  float bola = exp(-r * r * 9.0) * 1.8 + 0.10 / (r + 0.08) * exp(-r * 2.5);
  bola *= cabeza * (0.9 + 0.1 * sin(tiempo * 40.0));

  float total = (estela * 0.7 + bola) * fuerza;
  vec3 color = verde * total + vec3(0.8) * smoothstep(0.9, 2.2, total);
  float corte = smoothstep(borde, borde * 0.6, max(abs(p.y), max(-p.x, p.x - largo)));
  salida = vec4(color * corte, 1.0);
}`;

/** Muzzle flash when shooting and sparks on impact. */
export const IMPACTO = `#version 300 es
precision highp float;
in vec2 p;
out vec4 salida;
uniform float borde;
uniform float fuerza;
uniform float semilla;
float neon(float d, float grosor) { return grosor / (abs(d) + grosor * 0.45); }
${RUIDO}
void main() {
  float r = length(p);
  float avance = 1.0 - fuerza;
  float abre = 1.0 - fuerza * fuerza * fuerza;
  vec3 verde = vec3(0.12, 1.0, 0.32);
  float luz = neon(r - abre * 0.85, 0.014) * fuerza * fuerza;
  // Shards flying off in irregular directions.
  float sector = atan(p.y, p.x) / 6.2831853 * 11.0;
  float n = mod(floor(sector), 11.0);
  float lejos = abre * (0.45 + 0.6 * azar(vec2(n, semilla)));
  float lado = (fract(sector) - 0.5) * r * 0.57;
  luz += neon(lado, 0.010) * smoothstep(lejos * 0.15, lejos * 0.7, r) * smoothstep(lejos, lejos * 0.92, r)
    * fuerza;
  luz += exp(-r * r * 14.0) * pow(fuerza, 5.0) * 2.5;
  vec3 color = verde * luz * 0.8 + vec3(0.8) * smoothstep(0.9, 2.2, luz);
  salida = vec4(color * smoothstep(borde, borde * 0.7, r), 1.0);
}`;
