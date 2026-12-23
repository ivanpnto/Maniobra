import { expect, test } from 'vitest';
import type { PuntoMano } from '../src/base/detector';
import type { Mano } from '../src/base/manos';
import { zonaVisible } from '../src/base/puntero';
import { Juego, MAXIMO, POR_PELOTA, RADIO } from '../src/modos/malabares/juego';
import { GRAVEDAD, lanzar, Rastro } from '../src/modos/malabares/lanzamiento';

const ZONA = { izquierda: 0, derecha: 1, arriba: 0, abajo: 1 };
const ASPECTO = 16 / 9;

/** Hand with the fingers at (x, y), in image heights. */
function mano(x: number, y: number, pellizco: boolean, acabaDePellizcar = false, id = 1): Mano {
  const puntos: PuntoMano[] = Array.from({ length: 21 }, () => ({ x: x / ASPECTO, y, z: 0 }));
  puntos[0] = { x: x / ASPECTO, y: y + 0.25, z: 0 };
  puntos[9] = { x: x / ASPECTO, y: y + 0.1, z: 0 };
  return {
    id, lado: 'derecha', puntos, pellizco, acabaDePellizcar,
    cursor: { x: 0, y: 0 }, agarre: { x: 0, y: 0 },
  };
}

/** A fake player that moves the hand and catches the ball wherever it is. */
function mesa(record = 0, dt = 16) {
  const juego = new Juego(record);
  const paso = (...manos: Mano[]) => juego.actualizar(manos, ZONA, ASPECTO, dt);
  paso();
  const pelota = () => juego.pelotas[0]!;
  const coger = (id = 1) => {
    const { x, y } = pelota();
    paso(mano(x, y, true, true, id));
    paso(mano(x, y, true, false, id));
  };
  /** Raises the hand at `v` heights per second for 160 ms and opens the fingers. */
  const tirar = (v: number, vx = 0) => {
    const { x, y } = pelota();
    const s = dt / 1000;
    const pasos = Math.round(160 / dt);
    for (let i = 1; i <= pasos; i++) paso(mano(x + vx * s * i, y - v * s * i, true));
    // Opens the fingers: they must be seen like that for a moment.
    for (let t = 0; t < 64; t += dt) paso(mano(x + vx * s * pasos, y - v * s * pasos, false));
  };
  const volar = (ms: number, hasta = () => false) => {
    for (let t = 0; t < ms && !hasta(); t += dt) paso();
  };
  return { juego, paso, pelota, coger, tirar, volar };
}

test('el rastro da la velocidad más alta de la subida, no la del frenazo', () => {
  const r = new Rastro();
  let y = 1;
  for (let t = 0; t <= 96; t += 16) r.anotar(0, (y -= 0.032), t);
  for (let t = 112; t <= 144; t += 16) r.anotar(0, y, t);
  expect(r.velocidad().y).toBeCloseTo(-2, 1);
  expect(new Rastro().velocidad()).toEqual({ x: 0, y: 0 });
});

test('un lanzamiento más fuerte sube más, pero nunca se sale por arriba', () => {
  const altura = (v: number) => lanzar({ x: 0, y: -v }, 0.6).y ** 2 / (2 * GRAVEDAD);
  expect(altura(2)).toBeGreaterThan(altura(1) * 1.3);
  expect(altura(3)).toBeGreaterThan(altura(2) * 1.2);
  expect(altura(50)).toBeLessThanOrEqual(0.6 + 1e-9);
  const inclinado = lanzar({ x: 1, y: -2 }, 0.6);
  expect(inclinado.x / inclinado.y).toBeCloseTo(-0.5);
});

test('coger, lanzar y volver a coger cuenta una captura', () => {
  const m = mesa();
  m.volar(3000);
  expect(m.pelota().estado).toBe('espera'); // It does not fall until someone starts.
  m.coger();
  expect(m.juego.fase).toBe('jugando');
  m.tirar(2);
  expect(m.pelota().estado).toBe('aire');
  m.volar(3000, () => m.pelota().vy > 0.5);
  m.coger();
  expect(m.juego).toMatchObject({ capturas: 1, record: 1, superado: false }); // The first time beats nothing.
});

test.each([
  ['para arriba y abre tarde', { sube: 0.2, tarde: 200 }],
  ['apenas mueve la mano', { sube: 0.05, tarde: 60 }],
  ['solo abre los dedos', { sube: 0, tarde: 0 }],
  ['el pellizco parpadea al coger impulso', { sube: 0.2, tarde: 30, falla: 'parpadea' }],
  ['la mano se pierde al coger impulso', { sube: 0.2, tarde: 30, falla: 'se pierde' }],
])('la pelota sube aunque el gesto no sea perfecto: %s', (_, gesto) => {
  const { sube, tarde, falla } = gesto as { sube: number; tarde: number; falla?: string };
  const m = mesa();
  m.coger();
  let { x, y } = m.pelota();
  const llevar = (ms: number, avance: number, fallo?: string) => {
    const pasos = Math.round(ms / 16);
    for (let i = 0; i < pasos; i++) {
      y += avance / pasos;
      const malo = fallo && i >= 4 && i < 6;
      if (malo && fallo === 'se pierde') m.paso();
      else m.paso(mano(x, y, !malo));
    }
  };
  llevar(180, 0.08, falla);
  expect(m.pelota().estado).toBe('cogida');
  llevar(200, -sube);
  llevar(tarde, 0);
  let minima = 1;
  for (let t = 0; t < 700; t += 16) {
    m.paso(mano(x, y, false));
    minima = Math.min(minima, m.pelota().y);
  }
  expect(minima).toBeLessThan(y - 0.12);
});

test('soltarla y cogerla enseguida no cuenta', () => {
  const m = mesa();
  m.coger();
  m.tirar(0.5);
  m.volar(100);
  m.coger();
  expect(m.pelota().estado).toBe('cogida');
  expect(m.juego.capturas).toBe(0);
});

test('no se coge con la mano ya cerrada ni desde lejos, y sí cerrando un poco antes', () => {
  const m = mesa();
  const { x, y } = m.pelota();
  m.paso(mano(x + 0.4, y, true, true));
  for (let i = 0; i < 20; i++) m.paso(mano(x + 0.4 - i * 0.02, y, true));
  expect(m.pelota().estado).toBe('espera');
  m.paso(mano(x + 0.2, y, true, true));
  m.paso(mano(x + 0.1, y, true));
  expect(m.pelota().estado).toBe('cogida');
});

test('si la mano desaparece mientras lanza, la pelota sale igual', () => {
  const m = mesa();
  m.coger();
  const { x, y } = m.pelota();
  for (let i = 1; i <= 10; i++) m.paso(mano(x, y - i * 0.03, true));
  m.volar(64);
  expect(m.pelota().estado).toBe('aire');
  expect(m.pelota().vy).toBeLessThan(-0.5);
});

test('al caer acaba la ronda, guarda el récord y ofrece otra pelota', () => {
  const m = mesa(5);
  m.coger();
  m.tirar(1.5);
  m.volar(5000, () => m.juego.fase === 'caida');
  expect(m.juego).toMatchObject({ fase: 'caida', record: 5, superado: false });
  m.volar(1500);
  expect(m.pelota().estado).toBe('espera');
});

test('rebota en los lados sin salirse', () => {
  const m = mesa();
  m.coger();
  m.tirar(2, 4);
  let maxima = 0;
  m.volar(1500, () => ((maxima = Math.max(maxima, m.juego.pelotas[0]?.x ?? 0)), false));
  expect(maxima).toBeCloseTo(ASPECTO - RADIO, 1);
  expect(maxima).toBeLessThanOrEqual(ASPECTO - RADIO + 1e-9);
});

test('la altura no depende de la fluidez de la pantalla', () => {
  const alturas = [8, 16, 32].map((dt) => {
    const m = mesa(0, dt);
    m.coger();
    m.tirar(1.5);
    let minima = 1;
    m.volar(2000, () => ((minima = Math.min(minima, m.juego.pelotas[0]?.y ?? 1)), false));
    return minima;
  });
  expect(Math.max(...alturas) - Math.min(...alturas)).toBeLessThan(0.05);
});

test('la zona visible quita lo que recorta la ventana', () => {
  const imagen = { ancho: 1280, alto: 720 };
  expect(zonaVisible(imagen, { ancho: 640, alto: 360 })).toEqual(ZONA);
  // In a square window only the center is visible.
  const { izquierda, derecha, arriba, abajo } = zonaVisible(imagen, { ancho: 500, alto: 500 });
  expect([izquierda, derecha]).toEqual([expect.closeTo(0.21875), expect.closeTo(0.78125)]);
  expect([arriba, abajo]).toEqual([0, 1]);
});

/** Plays on its own: each free hand catches the lowest falling ball and throws it to the other. */
function malabarista(ms: number, dt = 16) {
  const juego = new Juego();
  const manos = [0.6, 1.2].map((x, i) => ({ id: i + 1, x, y: 0.7, sube: 0, cierra: false }));
  let maximo = 0;
  for (let t = 0; t < ms && juego.fase !== 'caida'; t += dt) {
    const vistas = manos.map((h) => {
      let acaba = false;
      if (h.sube > 0) {
        // Carries the ball upwards, leaning towards the other hand, and releases it at the end.
        h.y -= 0.02;
        h.x += h.id === 1 ? 0.004 : -0.004;
        h.sube -= dt;
        h.cierra = h.sube > 0;
      } else {
        h.cierra = false;
        const otra = manos.find((m) => m !== h)!;
        const lado = (x: number) => (h.id === 1 ? x < 0.9 : x >= 0.9);
        const objetivo = juego.pelotas
          .filter((p) => (p.estado === 'aire' && p.vy > 0 && p.y > 0.5 && lado(p.x))
            || (p.estado === 'espera' && (h.id === 1 || otra.sube > 0)))
          .sort((a, b) => b.y - a.y)[0];
        h.y = Math.min(0.75, h.y + 0.04);
        if (objetivo) {
          Object.assign(h, { x: objetivo.x, y: objetivo.y, sube: 176, cierra: true });
          acaba = true;
        }
      }
      return mano(h.x, h.y, h.cierra, acaba, h.id);
    });
    juego.actualizar(vistas, ZONA, ASPECTO, dt);
    maximo = Math.max(maximo, juego.pelotas.length);
  }
  return { juego, maximo };
}

test('avisa una sola vez de cada cosa que pasa', () => {
  const m = mesa(1);
  const vistos: string[] = [];
  const original = m.juego.actualizar.bind(m.juego);
  m.juego.actualizar = (...datos) => {
    original(...datos);
    vistos.push(...m.juego.sucesos.map((s) => s.tipo));
  };
  m.coger();
  for (let i = 0; i < 2; i++) {
    m.tirar(2);
    m.volar(3000, () => m.pelota().vy > 0.5);
    m.coger();
  }
  m.tirar(1.5);
  m.volar(4000, () => m.juego.fase === 'espera');
  expect(vistos).toEqual([
    'coger', 'lanzar', 'coger', 'lanzar', 'record', 'coger', 'lanzar', 'caer', 'fin',
  ]);
});

test('entra una pelota cada diez capturas, hasta tres, y se puede seguir jugando', () => {
  const { juego, maximo } = malabarista(60000);
  expect(maximo).toBe(MAXIMO);
  expect(juego.capturas).toBeGreaterThan(POR_PELOTA * 2);
});

/** A round with one ball and just enough catches for the second to come in. */
function conDos() {
  const m = mesa();
  m.coger();
  m.juego.capturas = POR_PELOTA;
  const { x, y } = m.pelota();
  const sujetar = (...otras: Mano[]) => m.paso(mano(x, y, true), ...otras);
  sujetar();
  return { ...m, sujetar };
}

test('la pelota nueva espera un rato y luego cae', () => {
  const { juego, sujetar } = conDos();
  expect(juego.pelotas[1]!.estado).toBe('espera');
  for (let t = 0; t < 3500; t += 16) sujetar();
  expect(juego.pelotas[1]).toMatchObject({ estado: 'espera', prisa: expect.closeTo(0.88, 1) });
  for (let t = 0; t < 3000 && juego.fase === 'jugando'; t += 16) sujetar();
  expect(juego.fase).toBe('caida');
  expect(juego.pelotas.every((p) => p.estado === 'aire')).toBe(true); // They all fall.
});

test('coger la que entra no suma, y una mano no lleva dos', () => {
  const { juego, sujetar, paso } = conDos();
  const { x, y } = juego.pelotas[1]!;
  paso(mano(x, y, true, true));
  expect(juego.pelotas[1]!.estado).toBe('espera');
  sujetar(mano(x, y, true, true, 2));
  expect(juego.pelotas.map((p) => p.estado)).toEqual(['cogida', 'cogida']);
  expect(juego.capturas).toBe(POR_PELOTA);
});
