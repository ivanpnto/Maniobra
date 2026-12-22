import { expect, test } from 'vitest';
import { Medidor } from '../src/base/medidor';

test('sin datos no divide entre cero', () => {
  expect(new Medidor().resumen()).toEqual({
    pantalla: 0, camara: 0, deteccionMedia: 0, deteccionP95: 0, peorPausa: 0, conMano: 0,
  });
});

test('distingue el ritmo de la pantalla del de la cámara', () => {
  const m = new Medidor();
  for (let i = 0; i <= 60; i++) {
    const t = (i * 1000) / 60;
    if (i % 2 === 0) m.deteccion(t, 10, i % 4 === 0 ? 1 : 0);
    m.pintado(t);
  }
  const r = m.resumen();
  expect(r.pantalla).toBeCloseTo(60);
  expect(r.camara).toBeCloseTo(30);
  expect(r.conMano).toBeCloseTo(16 / 31);
});

test('el percentil 95 y la peor pausa delatan tirones que la media oculta', () => {
  const m = new Medidor();
  for (let i = 0; i < 20; i++) m.deteccion(i, i < 18 ? 10 : 100, 1);
  [0, 16, 32, 232, 248].forEach((t) => m.pintado(t));
  const r = m.resumen();
  expect(r.deteccionMedia).toBeCloseTo(19);
  expect(r.deteccionP95).toBe(100);
  expect(r.peorPausa).toBe(200);
});

test('la ventana olvida lo antiguo', () => {
  const m = new Medidor(1000);
  m.deteccion(0, 500, 1);
  m.pintado(0);
  m.deteccion(2000, 10, 0);
  m.pintado(2000);
  const r = m.resumen();
  expect(r.deteccionMedia).toBe(10);
  expect(r.conMano).toBe(0);
});
