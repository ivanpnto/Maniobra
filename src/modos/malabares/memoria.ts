/**
 * Lo que el modo recuerda entre visitas. El navegador puede tener bloqueado el almacenamiento:
 * entonces se juega igual, y lo guardado dura hasta salir.
 */
const PREFIJO = 'maniobra.malabares.';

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
    // Nada que hacer: ver arriba.
  }
}
