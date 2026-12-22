import { expect, test } from 'vitest';
import type { Mano } from '../src/base/manos';
import { Arrastre } from '../src/modos/imagen/arrastre';

const BARRA = { left: 100, right: 180, top: 100, bottom: 500 };
const mano = (y: number, pellizco: boolean, acabaDePellizcar = false, id = 1, x = 140): Mano => ({
  id, lado: 'derecha', puntos: [], cursor: { x, y }, agarre: { x, y }, pellizco, acabaDePellizcar,
});
const con = (a: Arrastre) => (manos: Mano[], valor: number) => a.actualizar(manos, BARRA, 400, valor);

test('no salta al agarrarla, sigue a la mano y se queda donde se suelta', () => {
  const paso = con(new Arrastre());
  expect(paso([mano(400, true, true)], 0.5)).toBe(0.5);
  expect(paso([mano(300, true)], 0.5)).toBe(0.75);
  expect(paso([mano(200, false)], 0.75)).toBe(0.75);
  expect(paso([mano(100, false)], 0.75)).toBe(0.75);
});

test('sigue agarrada aunque la mano salga de la barra, sin pasarse de los límites', () => {
  const paso = con(new Arrastre());
  paso([mano(300, true, true)], 0.5);
  expect(paso([mano(-900, true, false, 1, 700)], 0.5)).toBe(1);
  expect(paso([mano(2000, true, false, 1, 700)], 1)).toBe(0);
});

test('no se agarra pellizcando fuera ni entrando con la mano ya cerrada', () => {
  const a = new Arrastre();
  const paso = con(a);
  paso([mano(300, true, true, 1, 700)], 0.5);
  paso([mano(300, true)], 0.5);
  expect(a.activo).toBe(false);
});

test('la otra mano no la roba, y se suelta si la mano desaparece', () => {
  const a = new Arrastre();
  const paso = con(a);
  paso([mano(300, true, true, 1)], 0.5);
  expect(paso([mano(300, true, false, 1), mano(100, true, true, 2)], 0.5)).toBe(0.5);
  paso([], 0.5);
  expect(a.activo).toBe(false);
});

test('al restablecer con la barra agarrada, no vuelve a su sitio anterior', () => {
  const a = new Arrastre();
  const paso = con(a);
  paso([mano(300, true, true)], 0.5);
  a.soltar();
  expect(paso([mano(200, true)], 0.5)).toBe(0.5);
});
