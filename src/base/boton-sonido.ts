import type { Altavoz } from './altavoz';

/** The mute button, next to the exit button and used in the same way. */
export class BotonSonido {
  readonly elemento = document.createElement('button');
  private readonly rotulo = document.createElement('span');

  constructor(private readonly altavoz: Altavoz) {
    const indicacion = document.createElement('small');
    indicacion.innerHTML = 'Mantén el índice<span class="de-sobra"> aquí</span>';
    this.rotulo.className = 'boton-rotulo';
    this.elemento.type = 'button';
    this.elemento.className = 'boton-modo boton-sonido';
    this.elemento.append(this.rotulo, indicacion);
    this.elemento.addEventListener('click', () => {
      altavoz.silenciado = !altavoz.silenciado;
      this.rotular();
    });
    this.rotular();
    this.conManos(true);
  }

  /** In full action, a raised hand would press it by accident. The mouse always works. */
  conManos(si: boolean): void {
    if (si === 'mantener' in this.elemento.dataset) return;
    if (si) this.elemento.dataset.mantener = '';
    else delete this.elemento.dataset.mantener;
    this.elemento.style.removeProperty('--avance');
    this.elemento.classList.remove('apuntado');
  }

  private rotular(): void {
    this.rotulo.innerHTML = this.altavoz.silenciado
      ? '<span class="de-sobra">Activar </span>sonido'
      : 'Silenciar';
  }
}
