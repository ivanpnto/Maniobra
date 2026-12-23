import { expect, test } from 'vitest';
import type { Altavoz } from '../src/base/altavoz';
import type { Escena } from '../src/modos/hechizos/luz';
import { Sonido } from '../src/modos/hechizos/sonido';

const VACIA: Escena = { escudos: [], fuegos: [], rayos: [], balas: [], impactos: [] };
const RAYO: Escena = {
  ...VACIA,
  rayos: [{ a: { x: 0.3, y: 0.5 }, b: { x: 0.6, y: 0.5 }, grosor: 0.1, fuerza: 1, saltando: true }],
};

test('lo que se apaga en pantalla deja de sonar, y al volver suena de nuevo', () => {
  let sonando = 0;
  let chispazos = 0;
  const altavoz = {
    tono() {},
    soplo: () => chispazos++,
    voz() {
      sonando++;
      return { ajustar() {}, parar: () => sonando-- };
    },
  } as unknown as Altavoz;
  const s = new Sonido(altavoz);
  const imagenes = (escena: Escena) => {
    for (let i = 0; i < 10; i++) s.sostener(escena, 16 / 9, i / 60, () => 0);
  };
  imagenes(RAYO);
  expect([sonando, chispazos]).toEqual([2, 1]);
  imagenes(VACIA);
  expect([sonando, chispazos]).toEqual([0, 1]);
  imagenes(RAYO);
  expect([sonando, chispazos]).toEqual([2, 2]);
});
