import { expect, test } from 'vitest';
import { Manos } from '../src/base/manos';
import { aVentana, suavizar } from '../src/base/puntero';
import { mano } from './ayuda';

const HD = { ancho: 1280, alto: 720 };
const abierta = mano(0.5, 0.5, 0.9, 0.1);
const cerrada = mano(0.5, 0.5, 0.9, 0.01);
const dudosa = mano(0.5, 0.5, 0.9, 0.04); // Entre los dos umbrales.

test('el pellizco se entrega una sola vez y no parpadea en el límite', () => {
  const m = new Manos();
  const paso = (i: number, d: ReturnType<typeof mano>) => {
    m.detectadas([d], i * 60, HD, HD);
    const { pellizco, acabaDePellizcar } = m.avanzar(16, 720)[0]!;
    m.consumir();
    return [pellizco, acabaDePellizcar];
  };
  expect(paso(0, abierta)).toEqual([false, false]);
  expect(paso(1, dudosa)).toEqual([false, false]);
  expect(paso(2, cerrada)).toEqual([true, true]);
  expect(m.avanzar(16, 720)[0]!.acabaDePellizcar).toBe(false);
  expect(paso(3, dudosa)).toEqual([true, false]);
  expect(paso(4, abierta)).toEqual([false, false]);
});

test('una mano que aparece ya cerrada no pulsa nada', () => {
  const m = new Manos();
  m.detectadas([cerrada], 0, HD, HD);
  expect(m.avanzar(16, 720)[0]).toMatchObject({ pellizco: true, acabaDePellizcar: false });
});

test('un fallo suelto de detección no suelta el pellizco', () => {
  const m = new Manos();
  m.detectadas([abierta], 0, HD, HD);
  m.detectadas([cerrada], 60, HD, HD);
  m.detectadas([], 120, HD, HD);
  expect(m.avanzar(16, 720)[0]?.pellizco).toBe(true);
  m.detectadas([], 300, HD, HD);
  expect(m.avanzar(16, 720)).toHaveLength(0);
});

test('la ventana refleja la imagen y descuenta el recorte', () => {
  expect(aVentana({ x: 0, y: 0 }, HD, HD)).toEqual({ x: 1280, y: 0 });
  // Ventana cuadrada: se recortan 280 píxeles por cada lado de la imagen.
  expect(aVentana({ x: 0.5, y: 1 }, HD, { ancho: 720, alto: 720 })).toEqual({ x: 360, y: 720 });
  expect(aVentana({ x: 0, y: 0 }, HD, { ancho: 720, alto: 720 }).x).toBe(1000);
});

test('el cursor filtra más el temblor que el movimiento', () => {
  const avance = (d: number) => suavizar({ x: 0, y: 0 }, { x: d, y: 0 }, 16, 1000).x / d;
  expect(avance(2)).toBeLessThan(0.2);
  expect(avance(200)).toBeGreaterThan(0.5);
});
