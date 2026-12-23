import { expect, test } from 'vitest';
import { Calidad } from '../src/base/calidad';

/** A computer that delivers those frames per second at each level. */
function usar(c: Calidad, ritmos: [number, number, number], segundos: number): number[] {
  const niveles: number[] = [];
  for (let t = 0; t < segundos * 1000; ) {
    const dt = 1000 / ritmos[c.nivel];
    c.imagen(dt);
    t += dt;
    if (niveles.at(-1) !== c.nivel) niveles.push(c.nivel);
  }
  return niveles;
}

test('un equipo que va bien no pierde calidad, tampoco con un tirón suelto', () => {
  const c = new Calidad();
  expect(usar(c, [60, 60, 60], 20)).toEqual([0]);
  c.imagen(400);
  expect(usar(c, [60, 60, 60], 20)).toEqual([0]);
  c.imagen(30_000);
  expect(usar(c, [144, 144, 144], 5)).toEqual([0]);
});

test('uno lento baja hasta ir fluido, sin tocar más de lo necesario', () => {
  expect(usar(new Calidad(), [30, 52, 60], 20)).toEqual([0, 1]);
  expect(usar(new Calidad(), [18, 28, 40], 20)).toEqual([0, 1, 2]);
});

test('si bajar no mejora nada, recupera la calidad', () => {
  const c = new Calidad();
  expect(usar(c, [30, 30, 30], 60)).toEqual([0, 1, 2, 0]);
});

test('vuelve a subir cuando sobra, pero no se pasa el rato cambiando', () => {
  const pasajero = new Calidad();
  usar(pasajero, [30, 60, 60], 5);
  expect(usar(pasajero, [60, 60, 60], 30).at(-1)).toBe(0);
  const justo = usar(new Calidad(), [30, 60, 60], 120);
  expect(justo.length).toBeLessThanOrEqual(8);
});
