import { expect, test } from 'vitest';
import type { PuntoMano } from '../src/base/detector';
import type { Mano } from '../src/base/manos';
import type { Lado } from '../src/base/seguimiento';
import { Balas } from '../src/modos/hechizos/balas';
import { Escudos } from '../src/modos/hechizos/escudos';
import { Fuegos } from '../src/modos/hechizos/fuegos';
import { Invocacion } from '../src/modos/hechizos/invocacion';
import { Llama, type Gesto } from '../src/modos/hechizos/llama';
import { medirPalma } from '../src/modos/hechizos/palma';
import { medirPistola, Pistolas } from '../src/modos/hechizos/pistola';
import { Rayos } from '../src/modos/hechizos/rayos';

/** Hand with the fingers up. `giro` 1 is the right palm facing the camera; -1, its back. */
function mano(giro: number, { dedos = 1, x = 0.5, lado = 'derecha' as Lado } = {}): Mano {
  const puntos: PuntoMano[] = Array.from({ length: 21 }, () => ({ x, y: 0.6, z: 0 }));
  [5, 9, 13, 17].forEach((base, i) => {
    const dx = (0.06 - i * 0.04) * giro;
    [0, 0.06, 0.1, 0.14].forEach((alto, j) => {
      const y = 0.4 - (j < 2 ? alto : dedos ? alto : 0.03 - alto / 2);
      puntos[base + j] = { x: x + dx, y, z: 0 };
    });
  });
  return {
    id: 1, lado, puntos, cursor: { x: 0, y: 0 }, agarre: { x: 0, y: 0 },
    pellizco: false, acabaDePellizcar: false,
  };
}

test('solo vale la palma abierta y de frente', () => {
  expect(medirPalma(mano(1), 1).abierta).toBe(true);
  expect(medirPalma(mano(-1), 1).abierta).toBe(false); // Back of the hand.
  expect(medirPalma(mano(0.2), 1).abierta).toBe(false); // Edge-on.
  expect(medirPalma(mano(1, { dedos: 0 }), 1).abierta).toBe(false); // Fist.
  expect(medirPalma(mano(-1, { lado: 'izquierda' }), 1).abierta).toBe(true);
});

const pasar = (i: Invocacion, ms: number, gesto: boolean, quieta = true) => {
  for (let t = 0; t < ms; t += 10) i.actualizar(gesto, quieta, 10);
};

test('pide un segundo de quietud y se apaga al perder el gesto', () => {
  const i = new Invocacion();
  pasar(i, 400, true);
  expect(i.carga).toBe(0); // A passing hand shows nothing.
  pasar(i, 450, true);
  expect(i.fuerza).toBe(0);
  expect(i.carga).toBeCloseTo(0.75);
  pasar(i, 1000, true);
  expect(i.fuerza).toBe(1);
  pasar(i, 600, false);
  expect(i.terminado).toBe(true);
});

test('una vez invocado aguanta el movimiento y un fallo breve de detección', () => {
  const i = new Invocacion();
  pasar(i, 2000, true);
  pasar(i, 1000, true, false);
  pasar(i, 150, false);
  pasar(i, 10, true);
  expect(i.fuerza).toBe(1);
});

test('saludar no invoca el escudo; parar la mano, sí', () => {
  const e = new Escudos();
  let visibles = e.actualizar([], 16 / 9, 16);
  for (let t = 0; t < 3000; t += 16) {
    visibles = e.actualizar([mano(1, { x: 0.5 + 0.1 * Math.sin(t / 95) })], 16 / 9, 16);
    expect(visibles.every((v) => v.fuerza === 0)).toBe(true);
  }
  for (let t = 0; t < 2200; t += 16) visibles = e.actualizar([mano(1)], 16 / 9, 16);
  expect(visibles[0]!.fuerza).toBe(1);
  for (let t = 0; t < 1000; t += 16) visibles = e.actualizar([], 16 / 9, 16);
  expect(visibles).toHaveLength(0);
});

test('distingue el puño de la mano suelta', () => {
  expect(medirPalma(mano(1, { dedos: 0 }), 1)).toMatchObject({ puno: true, suelta: false });
  expect(medirPalma(mano(-1), 1)).toMatchObject({ puno: false, suelta: true });
});

const quemar = (l: Llama, ms: number, gesto: Gesto) => {
  for (let t = 0; t < ms; t += 10) l.actualizar(gesto, 10);
};

test('el puño carga, al abrir prende y otro puño la consume', () => {
  const l = new Llama();
  quemar(l, 550, 'puno');
  expect(l.carga).toBe(0);
  quemar(l, 1100, 'puno');
  expect([l.carga, l.fuerza]).toEqual([1, 0]);
  quemar(l, 100, 'otro'); // Half-open hand.
  quemar(l, 5000, 'palma');
  expect([l.carga, l.fuerza]).toEqual([0, 1]);
  quemar(l, 3000, 'puno');
  expect([l.carga, l.fuerza]).toEqual([0, 0]); // The same fist does not charge again.
  quemar(l, 100, 'palma');
  expect(l.terminada).toBe(true);
  quemar(l, 1600, 'puno');
  expect(l.carga).toBe(1);
});

test('abrir demasiado pronto no prende, y la llama aguanta un fallo breve', () => {
  const l = new Llama();
  quemar(l, 1200, 'puno');
  quemar(l, 1000, 'palma');
  expect(l.fuerza).toBe(0);
  quemar(l, 1600, 'puno');
  quemar(l, 1000, 'palma');
  quemar(l, 150, 'ausente');
  expect(l.fuerza).toBe(1);
  quemar(l, 1000, 'ausente');
  expect(l.terminada).toBe(true);
});

test('una mano a medio cerrar no carga, y cancela lo cargado', () => {
  const l = new Llama();
  quemar(l, 5000, 'otro');
  expect(l.terminada).toBe(true);
  quemar(l, 1000, 'puno');
  quemar(l, 1000, 'otro');
  expect(l.carga).toBe(0);
  quemar(l, 1000, 'palma');
  expect(l.fuerza).toBe(0);
});

/** Flat hand with the fingers to one side: the palm faces up (1) or down (-1). */
function tumbada(sentido: number): Mano {
  const m = mano(1);
  return { ...m, puntos: m.puntos.map(({ x, y }) => ({ x: y, y: 0.5, z: (x - 0.5) * sentido })) };
}

test('sabe si la palma puede sostener algo', () => {
  expect(medirPalma(mano(1), 1).sosten).toBeCloseTo(1);
  expect(medirPalma(mano(-1), 1).sosten).toBeCloseTo(-1); // Back of the hand.
  expect(medirPalma(mano(-1, { lado: 'izquierda' }), 1).sosten).toBeCloseTo(1);
  expect(medirPalma(tumbada(1), 1).sosten).toBeCloseTo(1);
  expect(medirPalma(tumbada(-1), 1).sosten).toBeCloseTo(-1);
});

test('la llama se apaga al enseñar el dorso, cambiar de postura o perder la mano', () => {
  const casos: Mano[][] = [[mano(-1)], [tumbada(-1)], [pistola(0.65)], [{ ...mano(1), pellizco: true }], []];
  for (const manos of casos) {
    const f = new Fuegos();
    const paso = (m: Mano[], ms: number) => {
      let v = f.actualizar(m, 1, 0);
      for (let t = 0; t < ms; t += 10) v = f.actualizar(m, 1, 10);
      return v[0]?.fuerza ?? 0;
    };
    paso([mano(1, { dedos: 0 })], 1700);
    expect(paso([mano(1)], 1000)).toBe(1);
    expect(paso([tumbada(1)], 1000)).toBe(1); // Facing up, it still holds it.
    expect(paso(manos, 120)).toBe(1); // A tremor does not put it out.
    expect(paso([mano(1)], 50)).toBe(1);
    expect(paso(manos, 500)).toBe(0);
    expect(paso([mano(1)], 1000)).toBe(0); // It does not come back on its own.
  }
});

test('una mano con fuego no invoca el escudo', () => {
  const fuegos = new Fuegos();
  const escudos = new Escudos();
  const paso = (m: Mano, ms: number) => {
    let r = { fuego: 0, escudo: 0 };
    for (let t = 0; t < ms; t += 16) {
      const f = fuegos.actualizar([m], 1, 16);
      const e = escudos.actualizar([m], 1, 16, (id) => fuegos.ocupada(id));
      r = { fuego: f[0]?.fuerza ?? 0, escudo: e[0]?.fuerza ?? 0 };
    }
    return r;
  };
  paso(mano(1, { dedos: 0 }), 1700);
  expect(paso(mano(1), 3000)).toEqual({ fuego: 1, escudo: 0 });
  paso(mano(1, { dedos: 0 }), 1000);
  expect(paso(mano(1), 2500)).toEqual({ fuego: 0, escudo: 1 });
});

/** Pinches with both hands; `cambios` corrects the second one. */
const par = (cambios: Partial<Mano> = {}): Mano[] => {
  // Back facing the camera so that it does not count as an open palm.
  const una = { ...mano(-1, { x: 0.3 }), id: 1, pellizco: true };
  return [una, { ...mano(-1, { x: 0.7 }), id: 2, pellizco: true, ...cambios }];
};
const saltar = (r: Rayos, manos: Mano[], ms: number, ocupada?: (id: number) => boolean) => {
  let visibles = r.actualizar(manos, 1, 10, ocupada);
  for (let t = 10; t < ms; t += 10) visibles = r.actualizar(manos, 1, 10, ocupada);
  return visibles;
};

test('el rayo une dos pellizcos y se apaga al soltar uno', () => {
  const r = new Rayos();
  expect(saltar(r, par({ pellizco: false }), 1000)).toEqual([]);
  expect(saltar(r, par(), 100)).toEqual([]);
  const [rayo] = saltar(r, par(), 500);
  expect(rayo).toMatchObject({ fuerza: 1, saltando: true });
  expect([rayo!.a.x, rayo!.b.x]).toEqual([expect.closeTo(0.27), expect.closeTo(0.67)]);
  expect(r.ocupada(2)).toBe(true);
  expect(saltar(r, par({ pellizco: false }), 500)).toEqual([]);
  expect(r.ocupada(2)).toBe(false);
});

test('el rayo aguanta un fallo breve de detección y no sale con una mano ocupada', () => {
  const r = new Rayos();
  saltar(r, par(), 500);
  expect(saltar(r, par().slice(0, 1), 150)[0]?.fuerza).toBe(1);
  expect(saltar(r, par(), 100)[0]?.fuerza).toBe(1);
  expect(saltar(r, par().slice(0, 1), 800)).toEqual([]);
  expect(saltar(new Rayos(), par(), 1000, (id) => id === 2)).toEqual([]);
});

test('dos puños cargan fuego, no un rayo', () => {
  const r = new Rayos();
  const punos = [1, 2].map((id) => ({
    ...mano(1, { dedos: 0, x: id * 0.3 }), id, pellizco: true,
  }));
  expect(saltar(r, punos, 1000)).toEqual([]);
});

/** Sideways hand pointing to the right of the image. `pulgar`, its height in palms. */
function pistola(pulgar: number, { dedos = 1 } = {}): Mano {
  const puntos: PuntoMano[] = Array.from({ length: 21 }, () => ({ x: 0.3, y: 0.5, z: 0 }));
  [5, 9, 13, 17].forEach((base, i) => {
    const largo = i < dedos ? [0, 0.06, 0.1, 0.14] : [0, 0.05, 0.02, -0.03];
    largo.forEach((x, j) => (puntos[base + j] = { x: 0.5 + x, y: 0.5 + i * 0.03, z: 0 }));
  });
  puntos[4] = { x: 0.52, y: 0.5 - pulgar * 0.2, z: 0 };
  return { ...mano(1), puntos };
}

test('distingue la pistola de un dedo, la de dos, el puño y la palma', () => {
  expect(medirPistola(pistola(0.65), 1)).toMatchObject({ doble: false, angulo: 0 });
  expect(medirPistola(pistola(0.65, { dedos: 2 }), 1)?.doble).toBe(true);
  expect(medirPistola(pistola(0.65, { dedos: 0 }), 1)).toBeUndefined();
  expect(medirPistola(mano(1), 1)).toBeUndefined();
});

const apuntar = (p: Pistolas, m: Mano, ms: number) => {
  let tiros = 0;
  for (let t = 0; t < ms; t += 10) tiros += p.actualizar([m], 1, 10).filter((a) => a.dispara).length;
  return tiros;
};

test('cada bajada del pulgar dispara una vez', () => {
  const p = new Pistolas();
  expect(apuntar(p, pistola(0.1), 1000)).toBe(0); // Pointing is not aiming.
  expect(p.ocupada(1)).toBe(false);
  expect(apuntar(p, pistola(0.65), 1000)).toBe(0);
  expect(apuntar(p, pistola(0.1), 1000)).toBe(1);
  expect(apuntar(p, pistola(0.65), 200)).toBe(0);
  expect(apuntar(p, pistola(0.1), 200)).toBe(1);
  for (let t = 0; t < 300; t += 10) p.actualizar([], 1, 10);
  expect(p.ocupada(1)).toBe(false);
});

const LIMITES = { izquierda: 0, derecha: 1, arriba: 0, abajo: 1 };
const tiro = { x: 0.2, y: 0.5, angulo: 0, tamano: 0.2, doble: false };
const escudo = (x: number) => ({
  id: 7, x, y: 0.5, radio: 0.2, angulo: 0, carga: 0, fuerza: 1, golpe: 0, anguloGolpe: 0,
});

test('la bala rebota dentro de lo visible y acaba apagándose', () => {
  const b = new Balas();
  b.disparar({ ...tiro, angulo: 0.7 }, [], 2);
  const lados = new Set<string>();
  for (let t = 0; t < 1500; t += 16) {
    b.actualizar([], LIMITES, 2, 16);
    const punta = b.visibles(2).find((v) => v.cabeza)!.b;
    expect(Math.min(punta.x, punta.y)).toBeGreaterThanOrEqual(0);
    expect(Math.max(punta.x, punta.y)).toBeLessThanOrEqual(1);
    if (punta.x > 0.98) lados.add('x');
    if (punta.y > 0.98) lados.add('y');
  }
  expect(lados.size).toBe(2);
  for (let t = 0; t < 5000; t += 16) b.actualizar([], LIMITES, 2, 16);
  expect(b.visibles(2)).toEqual([]);
  expect(b.impactos).toEqual([]);
});

test.each([16, 100])('el escudo desvía la bala aunque pasen %i ms entre imágenes', (dt) => {
  const b = new Balas();
  const e = [escudo(0.7)];
  b.disparar(tiro, e, 1);
  const golpes = [];
  for (let t = 0; t < 400; t += dt) golpes.push(...b.actualizar(e, LIMITES, 1, dt));
  expect(golpes).toHaveLength(1);
  expect(golpes[0]!.id).toBe(7);
  expect(Math.abs(golpes[0]!.angulo)).toBeCloseTo(Math.PI);
  expect(b.visibles(1).find((v) => v.cabeza)!.b.x).toBeLessThan(0.5);
});

test('un disparo desde dentro del escudo sale sin chocar', () => {
  const b = new Balas();
  const e = [escudo(0.25)];
  b.disparar(tiro, e, 1);
  let golpes = 0;
  for (let t = 0; t < 300; t += 16) golpes += b.actualizar(e, LIMITES, 1, 16).length;
  expect(golpes).toBe(0);
});
