import { expect, test } from 'vitest';

const archivos = import.meta.glob('../src/modos/*/**/*.ts', {
  eager: true,
  query: '?raw',
  import: 'default',
}) as Record<string, string>;

// La norma del proyecto, comprobada: un modo no conoce a otro, ni la cámara, ni MediaPipe.
test.each(Object.entries(archivos))('%s solo usa su carpeta y la base', (ruta, codigo) => {
  const modo = ruta.split('/')[3]!;
  for (const [, destino] of codigo.matchAll(/(?:from|import)\s*\(?\s*['"]([^'"]+)['"]/g)) {
    expect(destino).not.toContain('mediapipe');
    if (!destino!.startsWith('.')) continue;
    const absoluta = new URL(destino!, new URL(ruta.replace('../', '/'), 'file:///')).pathname;
    expect(absoluta).toMatch(new RegExp(`^/src/(modos/${modo}|base)(/|$)`));
    expect(absoluta).not.toMatch(/^\/src\/base\/(camara|detector)/);
  }
});
