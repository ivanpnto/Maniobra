import { expect, test } from 'vitest';
import type { Altavoz } from '../src/base/altavoz';
import type { Mano } from '../src/base/manos';
import { Borrador } from '../src/modos/pintura/borrador';
import { nombre } from '../src/modos/pintura/guardar';
import { Pinceles, type Trazo } from '../src/modos/pintura/pinceles';
import { Sonido } from '../src/modos/pintura/sonido';

const INDICE = 8;

/** Mano abierta con la muñeca abajo; `doblados` recoge esos dedos, de 0 (pulgar) a 4. */
function mano(x: number, y: number, doblados: number[] = [], id = 1, lado = 'derecha'): Mano {
  const puntos = Array.from({ length: 21 }, () => ({ x, y: y + 0.17, z: 0 }));
  for (let dedo = 1; dedo < 5; dedo++) {
    const alturas = doblados.includes(dedo) ? [0, -0.06, 0.02, 0.05] : [0, -0.08, -0.12, -0.16];
    alturas.forEach((dy, j) => {
      puntos[1 + dedo * 4 + j] = { x: x + 0.1 - dedo * 0.04, y: y + dy, z: 0 };
    });
  }
  puntos[4] = doblados.includes(0) ? { x: x + 0.05, y: y + 0.03, z: 0 } : { x: x + 0.2, y, z: 0 };
  return { id, lado, puntos } as unknown as Mano;
}

function recorrer(dt: number, ms: number, donde: (t: number) => Mano[]): Trazo[] {
  const p = new Pinceles();
  const trazos: Trazo[] = [];
  for (let t = 0; t < ms; t += dt) trazos.push(...p.actualizar(donde(t), 1, dt).flat());
  return trazos;
}

test('los tramos de un dedo van seguidos, sin huecos', () => {
  const trazos = recorrer(16, 1000, (t) => [mano(0.3 + t / 4000, 0.5)]).filter((t) => t.color === 1);
  expect(trazos.length).toBeGreaterThan(50);
  trazos.slice(1).forEach((t, i) => {
    expect(t.x0).toBe(trazos[i]!.x);
    expect(t.y0).toBe(trazos[i]!.y);
  });
  expect(trazos.at(-1)!.vx).toBeCloseTo(0.25, 1);
});

test('un dedo doblado empuja, pero no pinta', () => {
  const trazos = recorrer(16, 500, (t) => [mano(0.3 + t / 4000, 0.5, [0, 2, 3, 4])]);
  expect(new Set(trazos.map((t) => t.color)).size).toBe(5);
  expect(new Set(trazos.filter((t) => t.pinta).map((t) => t.color))).toEqual(new Set([1]));
});

test('con el puño cerrado el pulgar no pinta, aunque quede por fuera', () => {
  const puno = (x: number) => mano(x, 0.5, [1, 2, 3, 4]);
  const trazos = recorrer(16, 500, (t) => [puno(0.3 + t / 4000)]);
  expect(trazos.length).toBeGreaterThan(100);
  expect(trazos.some((t) => t.pinta)).toBe(false);
  // Al cerrar una mano que estaba pintando, también deja de hacerlo.
  const p = new Pinceles();
  p.actualizar([mano(0.5, 0.5)], 1, 17);
  expect(p.yemas.every((y) => y.pinta)).toBe(true);
  p.actualizar([puno(0.5)], 1, 17);
  expect(p.yemas.some((y) => y.pinta)).toBe(false);
});

test('al señalar con el pulgar apoyado en la mano solo pinta el índice', () => {
  const p = new Pinceles();
  const m = mano(0.5, 0.5, [2, 3, 4]);
  // A media palma del nudillo del corazón.
  m.puntos[4] = { ...m.puntos[9]!, x: m.puntos[9]!.x + 0.085 };
  p.actualizar([m], 1, 17);
  expect(p.yemas.map((y) => y.pinta)).toEqual([false, true, false, false, false]);
});

test('el temblor de un dedo a medio doblar no corta el trazo', () => {
  const p = new Pinceles();
  let cambios = 0;
  let antes = true;
  for (let i = 0; i < 100; i++) {
    const m = mano(0.5, 0.5);
    // De la muñeca a la articulación hay 0,25: la punta oscila entre 0,9 y 0,96 veces esa distancia.
    m.puntos[INDICE]!.y = 0.67 - 0.25 * (i % 2 ? 0.9 : 0.96);
    p.actualizar([m], 1, 17);
    const { pinta } = p.yemas[1]!;
    if (i > 0 && pinta !== antes) cambios++;
    antes = pinta;
  }
  expect(cambios).toBe(0);
});

test('un salto del detector o una mano que vuelve con otro número no dejan una raya', () => {
  const largo = (t: Trazo) => Math.hypot(t.x - t.x0, t.y - t.y0);
  const salto = recorrer(16, 1000, (t) => [mano(t < 500 ? 0.2 : 0.7, 0.5)]);
  expect(Math.max(0, ...salto.map(largo))).toBe(0);
  const vuelve = recorrer(16, 1000, (t) =>
    t < 400 ? [mano(0.2, 0.5)] : t < 600 ? [] : [mano(0.4, 0.5, [], 2)],
  );
  expect(vuelve).toHaveLength(0);
});

test('pinta lo mismo a 30, 60 y 144 imágenes por segundo', () => {
  const finales = [33.3, 16.7, 6.94].map((dt) => {
    const trazos = recorrer(dt, 1000, (t) => [mano(0.3 + t / 4000, 0.5)]);
    return trazos.filter((t) => t.color === 1).at(-1)!.x;
  });
  expect(Math.max(...finales) - Math.min(...finales)).toBeLessThan(0.012);
});

test('tras una pausa larga no se acumulan pasos', () => {
  const p = new Pinceles();
  expect(p.actualizar([], 1, 2000).length).toBeLessThanOrEqual(4);
  expect(p.actualizar([], 1, 17).length).toBeLessThanOrEqual(2);
});

test('las dos manos no repiten color en el mismo dedo', () => {
  const p = new Pinceles();
  p.actualizar([mano(0.3, 0.5), mano(0.7, 0.5, [], 2, 'izquierda')], 1, 17);
  const colores = p.yemas.map((y) => y.color);
  expect(p.yemas).toHaveLength(10);
  for (let i = 0; i < 5; i++) expect(colores[i]).not.toBe(colores[i + 5]);
});

const CERRADA = [0, 1, 2, 3, 4];
/** Cuenta los borrados: cada elemento es lo que se ve durante unos milisegundos. */
function borrados(...escenas: [ms: number, ...manos: Mano[]][]): number {
  const p = new Pinceles();
  const b = new Borrador();
  let veces = 0;
  for (const [ms, ...manos] of escenas) {
    for (let t = 0; t < ms; t += 16) {
      p.actualizar(manos, 1, 16);
      const antes = b.borrando;
      b.actualizar(p.punos, 16);
      if (b.borrando && !antes) veces++;
    }
  }
  return veces;
}

test('solo borran los dos puños, y una vez por gesto', () => {
  const a = mano(0.3, 0.5, CERRADA);
  const b = mano(0.7, 0.5, CERRADA, 2, 'izquierda');
  const abierta = mano(0.7, 0.5, [], 2, 'izquierda');
  const senala = mano(0.7, 0.5, [0, 2, 3, 4], 2, 'izquierda');
  expect(borrados([1200, a, b])).toBe(1);
  expect(borrados([5000, a, b])).toBe(1);
  expect(borrados([1200, a, b], [600, a, abierta], [1200, a, b])).toBe(2);
  expect(borrados([4000, a], [4000, a, abierta], [4000, a, senala])).toBe(0);
  expect(borrados([700, a, b], [600, a, abierta], [700, a, b])).toBe(0);
});

test('perder un puño un instante no obliga a empezar de nuevo', () => {
  const a = mano(0.3, 0.5, CERRADA);
  const b = mano(0.7, 0.5, CERRADA, 2, 'izquierda');
  expect(borrados([600, a, b], [100, a], [700, a, b])).toBe(1);
});

test('el murmullo suena más con más velocidad, por su lado, y se apaga al parar', () => {
  let voces = 0;
  let ultimo = { volumen: 0, frecuencia: 0, lado: 0 };
  const altavoz = {
    tono() {},
    soplo() {},
    voz: () => (voces++, { ajustar: (e: typeof ultimo) => (ultimo = e), parar: () => voces-- }),
  } as unknown as Altavoz;
  const s = new Sonido(altavoz, () => 1);
  const trazo = (vx: number): Trazo =>
    ({ x0: 0.2, y0: 0, x: 0.2, y: 0, vx, vy: 0, color: 0, pinta: true });
  const media = (v: number) => {
    let suma = 0;
    for (let i = 0; i < 200; i++) {
      s.mover([v ? [trazo(v)] : []], (x) => 1 - 2 * x, 16);
      if (i >= 100) suma += ultimo.volumen / 100;
    }
    return suma;
  };
  const lento = media(0.2);
  expect(media(1)).toBeGreaterThan(lento * 3);
  expect(ultimo.lado).toBeCloseTo(0.6, 1);
  expect(voces).toBe(1);
  media(0);
  expect(voces).toBe(0);
});

test('el murmullo suena igual en una pantalla de 60 Hz que en una de 144', () => {
  const [a, b] = [16.67, 6.94].map((dt) => {
    let volumen = 0;
    const voz = { ajustar: (e: { volumen: number }) => (volumen = e.volumen), parar() {} };
    const s = new Sonido({ tono() {}, soplo() {}, voz: () => voz } as unknown as Altavoz, () => 1);
    const p = new Pinceles();
    let suma = 0;
    let n = 0;
    for (let t = 0; t < 2000; t += dt) {
      s.mover(p.actualizar([mano(0.2 + t / 4000, 0.5)], 1, dt), () => 0, dt);
      if (t > 1000) (suma += volumen), n++;
    }
    return suma / n;
  });
  expect(a).toBeGreaterThan(0.05);
  expect(b! / a!).toBeCloseTo(1, 1);
});

test('el nombre del dibujo lleva la fecha y vale en Windows', () => {
  const n = nombre(new Date(2026, 11, 3, 9, 5, 7));
  expect(n).toBe('Maniobra 2026-12-03 09.05.07.png');
  expect(n).not.toMatch(/[\\/:*?"<>|]/);
});
