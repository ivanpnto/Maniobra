import { expect, test } from 'vitest';
import type { Mano } from '../src/base/manos';
import { medirTirones, senala, type Dedo } from '../src/modos/marioneta/hilos';
import { Marionetas, type MarionetaVisible } from '../src/modos/marioneta/marionetas';
import { Palmadas } from '../src/modos/marioneta/palmada';

const ORDEN = ['indice', 'corazon', 'anular', 'menique'] as const;

/** Open hand with the palm facing the camera; `doblados` curls those fingers. */
function mano(x: number, y: number, doblados: Dedo[] = [], id = 1): Mano {
  const puntos = Array.from({ length: 21 }, () => ({ x, y: y + 0.17, z: 0 }));
  const poner = (i: number, dx: number, dy: number) => (puntos[i] = { x: x + dx, y: y + dy, z: 0 });
  ORDEN.forEach((dedo, i) => {
    const dx = 0.06 - i * 0.04;
    const alturas = doblados.includes(dedo) ? [0, -0.06, 0.02, 0.05] : [0, -0.08, -0.12, -0.16];
    alturas.forEach((dy, j) => poner(5 + i * 4 + j, dx, dy));
  });
  if (doblados.includes('pulgar')) poner(4, 0.05, 0.05);
  else poner(4, 0.2, 0.02);
  return { id, puntos } as unknown as Mano;
}

const SUELO = 0.97;
function mundo(dt = 16) {
  const m = new Marionetas();
  let v: readonly MarionetaVisible[] = [];
  return {
    pasar(ms: number, ...manos: Mano[]) {
      for (let t = 0; t < ms; t += dt) v = m.actualizar(manos, SUELO, 1, dt);
      return v;
    },
    puntos: () => v[0]!.puntos,
  };
}

test('cuelga derecha y quieta debajo de la mano', () => {
  const m = mundo();
  m.pasar(3000, mano(0.5, 0.3));
  const p = structuredClone(m.puntos());
  expect(p.cabeza.x).toBeCloseTo(0.5, 1);
  expect(p.cabeza.y).toBeGreaterThan(0.4);
  expect(p.pieA.y).toBeLessThan(SUELO);
  expect(p.pieA.y).toBeGreaterThan(p.caderaA.y + 0.12);
  expect(p.manoA.y).toBeGreaterThan(p.hombroA.y + 0.08);
  m.pasar(200, mano(0.5, 0.3));
  expect(Math.abs(m.puntos().manoA.y - p.manoA.y)).toBeLessThan(0.002);
});

test.each([
  ['indice', 'manoA', 'hombroA'],
  ['menique', 'manoB', 'hombroB'],
] as const)('levantar el %s levanta su brazo y solo ese, y bajarlo lo baja', (dedo, parte, hombro) => {
  const m = mundo();
  const otro = dedo === 'indice' ? 'menique' : 'indice';
  m.pasar(1500, mano(0.5, 0.3, ['indice', 'menique']));
  m.pasar(1200, mano(0.5, 0.3, [otro]));
  const p = structuredClone(m.puntos());
  expect(p[parte].y).toBeLessThan(p[hombro].y);
  const otra = parte === 'manoA' ? p.manoB : p.manoA;
  expect(otra.y).toBeGreaterThan(p[hombro].y + 0.07);
  m.pasar(1200, mano(0.5, 0.3, ['indice', 'menique']));
  expect(m.puntos()[parte].y).toBeGreaterThan(p[hombro].y + 0.07);
});

test('doblar el pulgar levanta la rodilla', () => {
  const m = mundo();
  m.pasar(1500, mano(0.5, 0.3));
  const antes = m.puntos().rodillaA.y;
  m.pasar(1200, mano(0.5, 0.3, ['pulgar']));
  expect(m.puntos().rodillaA.y).toBeLessThan(antes - 0.04);
});

test('el puño la deja caer y al abrirlo se levanta', () => {
  const m = mundo();
  m.pasar(3000, mano(0.5, 0.3));
  const cabeza = m.puntos().cabeza.y;
  expect(m.pasar(16, mano(0.5, 0.3))[0]!.boca).toBeLessThan(0.05);
  let boca = 0;
  for (let t = 0; t < 1500; t += 16) {
    boca = Math.max(boca, m.pasar(16, mano(0.5, 0.3, [...ORDEN]))[0]!.boca);
  }
  expect(boca).toBeGreaterThan(0.4);
  expect(m.puntos().cabeza.y).toBeGreaterThan(cabeza + 0.12);
  for (let t = 0; t < 2500; t += 16) {
    m.pasar(16, mano(0.5, 0.3));
    // It rises hanging, without being flung or turning upside down.
    const p = m.puntos();
    expect(p.cabeza.y).toBeGreaterThan(cabeza - 0.05);
    if (t > 700) expect(p.caderaA.y).toBeGreaterThan(p.cabeza.y);
  }
  expect(m.puntos().cabeza.y).toBeCloseTo(cabeza, 1);
});

test('aguanta un fallo breve; si la mano se va, cae y desaparece', () => {
  const m = mundo();
  m.pasar(1500, mano(0.5, 0.3));
  const cabeza = m.puntos().cabeza.y;
  m.pasar(600);
  expect(m.puntos().cabeza.y).toBeCloseTo(cabeza, 2);
  m.pasar(1200);
  expect(m.puntos().cabeza.y).toBeGreaterThan(cabeza + 0.1);
  expect(m.pasar(2500)).toHaveLength(0);
});

test('agitarla sin parar no la estira ni la rompe', () => {
  const m = mundo();
  m.pasar(1000, mano(0.5, 0.3));
  let peor = 0;
  for (let t = 0; t < 6000; t += 16) {
    const x = 0.5 + 0.3 * Math.sign(Math.sin(t / 90));
    m.pasar(16, mano(x, 0.35 + 0.2 * Math.sin(t / 47), t % 700 < 300 ? ['indice'] : []));
    const { hombroA, codoA, caderaB, rodillaB } = m.puntos();
    peor = Math.max(
      peor,
      Math.abs(Math.hypot(hombroA.x - codoA.x, hombroA.y - codoA.y) / 0.0608 - 1),
      Math.abs(Math.hypot(caderaB.x - rodillaB.x, caderaB.y - rodillaB.y) / 0.0804 - 1),
    );
  }
  expect(peor).toBeLessThan(0.15);
  m.pasar(3000, mano(0.5, 0.3));
  const p = m.puntos();
  expect(p.cabeza.y).toBeLessThan(p.hombroA.y);
  expect(p.hombroA.y).toBeLessThan(p.caderaA.y);
});

test('se mueve igual a 30, 60 y 144 imágenes por segundo', () => {
  const [a, b, c] = [33, 16.6, 6.9].map((dt) => {
    const m = mundo(dt);
    m.pasar(1500, mano(0.4, 0.3));
    m.pasar(600, mano(0.6, 0.3, ['menique']));
    return m.puntos().pieA;
  });
  expect(Math.abs(a!.x - b!.x)).toBeLessThan(0.03);
  expect(Math.abs(b!.x - c!.x)).toBeLessThan(0.03);
});

test('cada mano lleva la suya', () => {
  const v = mundo().pasar(1000, mano(0.25, 0.3), mano(0.75, 0.3, [], 2));
  expect(v.map((m) => m.id)).toEqual([1, 2]);
  expect(new Set(v.map((m) => m.traje)).size).toBe(2);
});

test('cada dedo toca una vez al doblarse, y la caída suena sin repiquetear en el suelo', () => {
  const m = mundo();
  m.pasar(3000, mano(0.5, 0.3));
  const oir = (ms: number, ...dedos: Dedo[]) => {
    const notas: Dedo[] = [];
    let golpes = 0;
    let recogidas = 0;
    for (let t = 0; t < ms; t += 16) {
      const [v] = m.pasar(16, mano(0.5, 0.3, dedos));
      notas.push(...v!.notas);
      golpes += v!.golpes.length;
      recogidas += Number(v!.recogida);
    }
    return { notas, golpes, recogidas };
  };
  expect(oir(1000)).toEqual({ notas: [], golpes: 0, recogidas: 0 });
  expect(oir(500, 'indice').notas).toEqual([]);
  expect(oir(1000).notas).toEqual(['indice']);
  oir(500, 'indice');
  expect(oir(1000).notas).toEqual(['indice']);
  expect(oir(1500, ...ORDEN).golpes).toBeGreaterThan(5);
  // A leg may take a while to give way; after that, silence.
  oir(1500, ...ORDEN);
  expect(oir(1500, ...ORDEN).golpes).toBe(0);
  expect(oir(1500).recogidas).toBe(1);
});

test('señalar no es lo mismo que mover un dedo', () => {
  const lee = (...dedos: Dedo[]) => senala(medirTirones(mano(0.5, 0.3, dedos), 1));
  expect(lee('corazon', 'anular', 'menique')).toBe(true);
  expect([lee(), lee('menique'), lee('anular', 'menique'), lee(...ORDEN)]).not.toContain(true);
});

test('dos marionetas chocan las manos una vez por acercamiento', () => {
  const m = mundo();
  const palmadas = new Palmadas();
  let total = 0;
  // The left one is the same hand mirrored: both index fingers thus end up on the inside.
  const izquierda = (x: number, ...dedos: Dedo[]) => {
    const { puntos } = mano(0, 0.3, dedos, 2);
    return { id: 2, puntos: puntos.map((p) => ({ ...p, x: x - p.x })) } as unknown as Mano;
  };
  const pasar = (ms: number, separacion: number, ...dedos: Dedo[]) => {
    for (let t = 0; t < ms; t += 16) {
      const a = mano(0.5 - separacion / 2, 0.3, dedos);
      palmadas.actualizar(m.pasar(16, a, izquierda(0.5 + separacion / 2, ...dedos)), 16);
      total += palmadas.nuevas.length;
    }
  };
  pasar(1500, 0.6);
  pasar(500, 0.6, 'indice');
  pasar(1500, 0.6);
  expect(total).toBe(0);
  pasar(1500, 0.24);
  expect(total).toBe(1);
  pasar(1500, 0.6);
  pasar(1500, 0.24);
  expect(total).toBe(2);
});

test('con una sola mano nunca hay dos marionetas, por mal que se detecte', () => {
  const m = mundo();
  let azar = 7;
  const dado = () => (azar = (azar * 16807) % 2147483647) / 2147483647;
  let id = 1;
  let caidas = 0;
  m.pasar(1000, mano(0.5, 0.3));
  for (let i = 0; i < 60; i++) {
    const x = 0.5 + 0.2 * Math.sin(i / 5);
    // It is lost for up to half a second and returns with another number, sometimes duplicated.
    const perdida = m.pasar(dado() * 500);
    if (dado() < 0.6) id++;
    const buena = m.pasar(300, mano(x, 0.3, [], id));
    const doble = dado() < 0.4 ? m.pasar(800, mano(x, 0.3, [], id), mano(x + 0.03, 0.32, [], 900 + i)) : buena;
    for (const v of [perdida, buena, doble]) {
      expect(v).toHaveLength(1);
      caidas += Number(v[0]!.suelta);
    }
  }
  expect(caidas).toBe(0);
});

test('una mano nueva recoge la que se quedó en el suelo, aunque sea la otra', () => {
  const m = mundo();
  m.pasar(1500, mano(0.5, 0.3));
  m.pasar(1500);
  const { puntos } = mano(0, 0.3, [], 5);
  const otra = { id: 5, puntos: puntos.map((p) => ({ ...p, x: 0.6 - p.x })) } as unknown as Mano;
  const v = m.pasar(3000, otra);
  expect(v).toHaveLength(1);
  expect(v[0]!.suelta).toBe(false);
  expect(v[0]!.puntos.cabeza.x).toBeCloseTo(0.6, 1);
});

test('con la mano relajada los brazos descansan, y con el dedo arriba siguen en alto', () => {
  const m = mundo();
  const relajada = (baja: number) => {
    const una = mano(0.5, 0.3);
    una.puntos[8]!.y += baja * 0.17;
    una.puntos[20]!.y += baja * 0.17;
    return una;
  };
  m.pasar(1500, mano(0.5, 0.3, ['indice', 'menique']));
  m.pasar(1200, mano(0.5, 0.3));
  expect(m.puntos().manoA.y).toBeLessThan(m.puntos().hombroA.y);
  m.pasar(2000, relajada(0.25));
  const { hombroA, codoA, manoA } = m.puntos();
  expect(codoA.y).toBeGreaterThan(hombroA.y + 0.05);
  expect(manoA.y).toBeGreaterThan(codoA.y + 0.045);
});
