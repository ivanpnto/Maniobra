import type { Mano } from '../../base/manos';
import { apunta, Arrastre } from './arrastre';

/** Barra vertical de -100 a 100. Dentro hay un control nativo: ratón y teclado también la mueven. */
export class Barra {
  readonly elemento = document.createElement('label');
  private readonly control = document.createElement('input');
  private readonly guia = document.createElement('span');
  private readonly numero = document.createElement('output');
  private readonly arrastre = new Arrastre();
  /** De 0 a 1 y sin redondear, para que un arrastre lento no avance a saltos. */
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

  /** De -1 a 1; 0 deja la imagen como está. */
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
    // Si una mano la tiene agarrada, la devolvería a su sitio en la siguiente imagen.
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
