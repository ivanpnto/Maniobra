import type { Punto } from './detector';
import type { Mano } from './manos';

const TIEMPO_MANTENER = 1000;
/** When pinching, the index finger drops a little: this margin avoids losing the button. */
const MARGEN = 28;

/**
 * Turns hands into clicks on normal HTML buttons:
 * - `data-pellizco`: pressed by pinching over it.
 * - `data-mantener`: pressed by keeping the hand over it for one second.
 * Since the result is a click, mouse and keyboard work without separate code.
 */
export class Interaccion {
  private apuntados = new Map<number, HTMLButtonElement>();
  private mantenido = new WeakMap<HTMLButtonElement, number>();

  constructor(private readonly raiz: HTMLElement) {}

  actualizar(manos: readonly Mano[], dt: number): void {
    const botones = [
      ...this.raiz.querySelectorAll<HTMLButtonElement>(
        'button[data-pellizco]:enabled, button[data-mantener]:enabled',
      ),
    ].filter((b) => b.checkVisibility());

    const apuntados = new Map<number, HTMLButtonElement>();
    let pulsado: HTMLButtonElement | undefined;
    for (const mano of manos) {
      const anterior = this.apuntados.get(mano.id);
      const boton =
        anterior && botones.includes(anterior) && dentro(anterior, mano.cursor, MARGEN)
          ? anterior
          : botones.find((b) => dentro(b, mano.cursor, 0));
      if (!boton) continue;
      apuntados.set(mano.id, boton);
      if (mano.acabaDePellizcar && 'pellizco' in boton.dataset) pulsado ??= boton;
    }
    this.apuntados = apuntados;

    const activos = new Set(apuntados.values());
    for (const b of botones) {
      b.classList.toggle('apuntado', activos.has(b));
      if (!('mantener' in b.dataset)) continue;
      const tiempo = activos.has(b) ? (this.mantenido.get(b) ?? 0) + dt : 0;
      const completo = tiempo >= TIEMPO_MANTENER;
      // After pressing it, the hand must move away: otherwise a toggle would change every second.
      this.mantenido.set(b, completo ? -Infinity : tiempo);
      const avance = Math.max(0, Math.min(1, tiempo / TIEMPO_MANTENER));
      b.style.setProperty('--avance', String(avance));
      if (completo) pulsado = b;
    }
    // Last of all: the click may change screens.
    pulsado?.click();
  }
}

/** Whether that point of the window is over a button pressed by keeping the hand on it. */
export function sobreBoton(p: Punto): boolean {
  return [...document.querySelectorAll<HTMLElement>('button[data-mantener]')].some(
    (b) => b.checkVisibility() && dentro(b, p, MARGEN),
  );
}

function dentro(boton: HTMLElement, p: Punto, margen: number): boolean {
  const r = boton.getBoundingClientRect();
  return (
    p.x >= r.left - margen && p.x <= r.right + margen &&
    p.y >= r.top - margen && p.y <= r.bottom + margen
  );
}
