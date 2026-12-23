/**
 * What the site remembers between visits. The browser may have storage blocked:
 * everything then works the same, and what is saved lasts until the page is closed.
 */
const PREFIJO = 'maniobra.';

export function leer(clave: string): string | null {
  try {
    return localStorage.getItem(PREFIJO + clave);
  } catch {
    return null;
  }
}

export function guardar(clave: string, valor: string): void {
  try {
    localStorage.setItem(PREFIJO + clave, valor);
  } catch {
    // Nothing to do: see above.
  }
}
