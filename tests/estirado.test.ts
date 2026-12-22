import { expect, test } from 'vitest';
import type { Mano } from '../src/base/manos';
import { aImagen, aVentana } from '../src/base/puntero';
import { esCierre, Estirado } from '../src/modos/imagen/estirado';

const mano = (id: number, x: number, y: number, pellizco = true, acabaDePellizcar = false): Mano => ({
  id, lado: 'derecha', puntos: [], cursor: { x, y }, agarre: { x, y }, pellizco, acabaDePellizcar,
});
const libre = () => true;

test('se abre con las dos manos, aunque no pellizquen a la vez, y termina al soltar una', () => {
  const e = new Estirado();
  expect(e.actualizar([mano(1, 500, 300, true, true), mano(2, 520, 320, false)], libre)).toBeUndefined();
  e.actualizar([mano(1, 500, 300), mano(2, 520, 320, true, true)], libre);
  expect(e.actualizar([mano(1, 700, 100), mano(2, 200, 600)], libre)).toEqual({
    left: 200, right: 700, top: 100, bottom: 600,
  });
  expect(e.actualizar([mano(1, 700, 100, false), mano(2, 200, 600)], libre)).toBeUndefined();
});

test('una mano que empezó en un control no abre el marco al salir de él', () => {
  const e = new Estirado();
  const enControl = (m: Mano) => m.id !== 1;
  e.actualizar([mano(1, 0, 0, true, true), mano(2, 500, 500, true, true)], enControl);
  expect(e.actualizar([mano(1, 400, 400), mano(2, 500, 500)], libre)).toBeUndefined();
});

test('solo se cierra si se juntan las manos', () => {
  expect(esCierre({ left: 0, right: 60, top: 0, bottom: 60 }, 720)).toBe(true);
  expect(esCierre({ left: 0, right: 400, top: 0, bottom: 10 }, 720)).toBe(false);
});

test('ir a la imagen y volver a la ventana no mueve el punto', () => {
  const imagen = { ancho: 1280, alto: 720 };
  const ventana = { ancho: 900, alto: 1000 };
  const p = aVentana(aImagen({ x: 123, y: 456 }, imagen, ventana), imagen, ventana);
  expect(p.x).toBeCloseTo(123);
  expect(p.y).toBeCloseTo(456);
});
