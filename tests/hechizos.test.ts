import { expect, test } from 'vitest';
import type { Punto } from '../src/base/detector';
import type { Mano } from '../src/base/manos';
import type { Lado } from '../src/base/seguimiento';
import { Escudos } from '../src/modos/hechizos/escudos';
import { Invocacion } from '../src/modos/hechizos/invocacion';
import { medirPalma } from '../src/modos/hechizos/palma';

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

test('pide medio segundo de quietud y se apaga al perder el gesto', () => {
  const i = new Invocacion();
  pasar(i, 400, true);
  expect(i.fuerza).toBe(0);
  expect(i.carga).toBeCloseTo(0.8);
  pasar(i, 500, true);
  expect(i.fuerza).toBe(1);
  pasar(i, 600, false);
  expect(i.terminado).toBe(true);
});

test('una vez invocado aguanta el movimiento y un fallo breve de detección', () => {
  const i = new Invocacion();
  pasar(i, 900, true);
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
  for (let t = 0; t < 1200; t += 16) visibles = e.actualizar([mano(1)], 16 / 9, 16);
  expect(visibles[0]!.fuerza).toBe(1);
  for (let t = 0; t < 1000; t += 16) visibles = e.actualizar([], 16 / 9, 16);
  expect(visibles).toHaveLength(0);
});
