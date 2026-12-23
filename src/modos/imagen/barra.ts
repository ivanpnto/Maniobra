import type { Mano } from '../../base/manos';
import { apunta, Arrastre } from './arrastre';

/** Vertical slider from -100 to 100. It wraps a native control: mouse and keyboard move it too. */
export class Barra {
  readonly elemento = document.createElement('label');
  private readonly control = document.createElement('input');
  private readonly guia = document.createElement('span');
  private readonly numero = document.createElement('output');
  private readonly arrastre = new Arrastre();
  /** From 0 to 1 and unrounded, so that a slow drag does not advance in jumps. */
  private posicion = 0.5;

  constructor(nombre: string, lado: 'izquierda' | 'derecha') {
    this.elemento.className = `barra barra-${lado}`;
    const titulo = document.createElement('span');
    titulo.className = 'barra-nombre';
    titulo.textContent = nombre;
    this.guia.className = 'barra-guia';
    Object.assign(this.control, { type: 'range', min: '-100', max: '100', step: '1', value: '0' });
    this.control.addEventListener('input', () => {
      this.posicion = (this.control.valueAsNumber + 100) / 200;
      this.pintar();
    });
    this.guia.append(this.control);
    this.elemento.append(this.numero, this.guia, titulo);
    this.pintar();
  }

  /** From -1 to 1; 0 leaves the image as it is. */
  get valor(): number {
    return this.posicion * 2 - 1;
  }

  actualizar(manos: readonly Mano[]): void {
    const zona = this.guia.getBoundingClientRect();
    const nueva = this.arrastre.actualizar(manos, zona, zona.height, this.posicion);
    this.elemento.classList.toggle('apuntada', manos.some((m) => apunta(m, zona)));
    this.elemento.classList.toggle('agarrada', this.arrastre.activo);
    if (nueva !== this.posicion) this.mover(nueva);
  }

  restablecer(): void {
    // If a hand is holding it, the hand would put it back on the next frame.
    this.arrastre.soltar();
    this.mover(0.5);
  }

  private mover(posicion: number): void {
    this.posicion = posicion;
    this.control.value = String(Math.round(this.valor * 100));
    this.pintar();
  }

  private pintar(): void {
    const n = Math.round(this.valor * 100);
    this.numero.value = n > 0 ? `+${n}` : String(n);
    this.guia.style.setProperty('--posicion', String(this.posicion));
  }
}
