/**
 * Lo que la web recuerda entre visitas. El navegador puede tener bloqueado el almacenamiento:
 * entonces todo funciona igual, y lo guardado dura hasta cerrar.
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
    // Nada que hacer: ver arriba.
  }
}
