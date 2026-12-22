import { expect, test } from 'vitest';
import type { Punto } from '../src/base/detector';
import type { Mano } from '../src/base/manos';
import type { Lado } from '../src/base/seguimiento';
import { Escudos } from '../src/modos/hechizos/escudos';
import { Fuegos } from '../src/modos/hechizos/fuegos';
import { Invocacion } from '../src/modos/hechizos/invocacion';
import { Llama, type Gesto } from '../src/modos/hechizos/llama';
import { medirPalma } from '../src/modos/hechizos/palma';
import { Rayos } from '../src/modos/hechizos/rayos';

/** Mano con los dedos hacia arriba. `giro` 1 es la palma derecha de frente; -1, su dorso. */
function mano(giro: number, { dedos = 1, x = 0.5, lado = 'derecha' as Lado } = {}): Mano {
  const puntos: Punto[] = Array.from({ length: 21 }, () => ({ x, y: 0.6 }));
  [5, 9, 13, 17].forEach((base, i) => {
    const dx = (0.06 - i * 0.04) * giro;
    [0, 0.06, 0.1, 0.14].forEach((alto, j) => {
      const y = 0.4 - (j < 2 ? alto : dedos ? alto : 0.03 - alto / 2);
      puntos[base + j] = { x: x + dx, y };
    });
  });
  return {
    id: 1, lado, puntos, cursor: { x: 0, y: 0 }, agarre: { x: 0, y: 0 },
    pellizco: false, acabaDePellizcar: false,
  };
}

test('solo vale la palma abierta y de frente', () => {
  expect(medirPalma(mano(1), 1).abierta).toBe(true);
  expect(medirPalma(mano(-1), 1).abierta).toBe(false); // Dorso.
  expect(medirPalma(mano(0.2), 1).abierta).toBe(false); // De canto.
  expect(medirPalma(mano(1, { dedos: 0 }), 1).abierta).toBe(false); // Puño.
  expect(medirPalma(mano(-1, { lado: 'izquierda' }), 1).abierta).toBe(true);
});

const pasar = (i: Invocacion, ms: number, gesto: boolean, quieta = true) => {
  for (let t = 0; t < ms; t += 10) i.actualizar(gesto, quieta, 10);
};

test('pide un segundo de quietud y se apaga al perder el gesto', () => {
  const i = new Invocacion();
  pasar(i, 400, true);
  expect(i.carga).toBe(0); // Una mano de paso no enseña nada.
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
  quemar(l, 100, 'otro'); // Mano a medio abrir.
  quemar(l, 5000, 'suelta');
  expect([l.carga, l.fuerza]).toEqual([0, 1]);
  quemar(l, 3000, 'puno');
  expect([l.carga, l.fuerza]).toEqual([0, 0]); // El mismo puño no vuelve a cargar.
  quemar(l, 100, 'suelta');
  expect(l.terminada).toBe(true);
  quemar(l, 1600, 'puno');
  expect(l.carga).toBe(1);
});

test('abrir demasiado pronto no prende, y la llama aguanta un fallo breve', () => {
  const l = new Llama();
  quemar(l, 1200, 'puno');
  quemar(l, 1000, 'suelta');
  expect(l.fuerza).toBe(0);
  quemar(l, 1600, 'puno');
  quemar(l, 1000, 'suelta');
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
  quemar(l, 1000, 'suelta');
  expect(l.fuerza).toBe(0);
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

/** Pellizca con las dos manos; `cambios` corrige la segunda. */
const par = (cambios: Partial<Mano> = {}): Mano[] => {
  // De dorso para que no cuente como palma abierta.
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
