import { expect, test } from 'vitest';

const archivos = import.meta.glob('../src/modos/*/**/*.ts', {
  eager: true,
  query: '?raw',
  import: 'default',
}) as Record<string, string>;

// The project's rule, enforced: a mode does not know another one, the camera or MediaPipe.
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
