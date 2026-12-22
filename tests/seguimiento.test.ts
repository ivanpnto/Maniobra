import { expect, test } from 'vitest';
import { Seguimiento } from '../src/base/seguimiento';
import { mano } from './ayuda';

const FOTOGRAMA = 60; // Ritmo real medido en el PC de referencia: unas 16 imágenes por segundo.
const ver = (s: Seguimiento, manos: ReturnType<typeof mano>[], i: number) =>
  Object.fromEntries(
    s
      .actualizar(manos, i * FOTOGRAMA, 16 / 9)
      .filter((m) => m.visto === i * FOTOGRAMA)
      .map((m) => [m.lado, m.puntos[1]!.x]),
  );

test('no depende del orden en que lleguen las manos', () => {
  const s = new Seguimiento();
  ver(s, [mano(0.3, 0.5, 0.9), mano(0.7, 0.5, -0.9)], 0);
  expect(ver(s, [mano(0.7, 0.5, -0.9), mano(0.3, 0.5, 0.9)], 1)).toEqual({
    derecha: 0.3,
    izquierda: 0.7,
  });
});

test('ignora que el modelo confunda los lados durante un movimiento rápido', () => {
  const s = new Seguimiento();
  for (let i = 0; i < 20; i++) {
    const x = 0.25 + 0.15 * Math.sin(i);
    const confundido = i >= 10 && i < 13 ? -1 : 1;
    const vistas = ver(s, [mano(x, 0.5, 0.9 * confundido), mano(x + 0.45, 0.5, -0.9 * confundido)], i);
    expect(vistas).toEqual({ derecha: x, izquierda: x + 0.45 });
  }
});

test('conserva los lados cuando las manos se cruzan', () => {
  const s = new Seguimiento();
  for (let i = 0; i <= 10; i++) {
    const x = 0.2 + 0.06 * i;
    expect(ver(s, [mano(x, 0.4, 0.9), mano(1 - x, 0.6, -0.9)], i)).toEqual({
      derecha: x,
      izquierda: 1 - x,
    });
  }
});

test('corrige el lado si la primera detección se equivocó', () => {
  const s = new Seguimiento();
  let vistas = ver(s, [mano(0.5, 0.5, -0.6)], 0);
  expect(vistas).toHaveProperty('izquierda');
  for (let i = 1; i < 20; i++) vistas = ver(s, [mano(0.5, 0.5, 0.95)], i);
  expect(vistas).toHaveProperty('derecha');
});

test('recuerda una mano perdida un instante, pero no para siempre', () => {
  const s = new Seguimiento();
  const id = (manos: ReturnType<typeof mano>[], ms: number) => s.actualizar(manos, ms, 16 / 9)[0]?.id;
  const primera = id([mano(0.3, 0.5, 0.9)], 0);
  id([], 60);
  expect(id([mano(0.32, 0.5, 0.9)], 120)).toBe(primera);
  expect(id([mano(0.32, 0.5, 0.9)], 900)).not.toBe(primera);
});
