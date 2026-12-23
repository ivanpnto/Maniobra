import type { Altavoz } from './altavoz';

/** El botón de silencio, al lado de Salir y con su mismo manejo. */
export class BotonSonido {
  readonly elemento = document.createElement('button');
  private readonly rotulo = document.createElement('span');

  constructor(private readonly altavoz: Altavoz) {
    const indicacion = document.createElement('small');
    indicacion.textContent = 'Mantén el índice aquí';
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

  /** En plena acción, una mano en alto lo pulsaría sin querer. El ratón funciona siempre. */
  conManos(si: boolean): void {
    if (si === 'mantener' in this.elemento.dataset) return;
    if (si) this.elemento.dataset.mantener = '';
    else delete this.elemento.dataset.mantener;
    this.elemento.style.removeProperty('--avance');
    this.elemento.classList.remove('apuntado');
  }

  private rotular(): void {
    this.rotulo.textContent = this.altavoz.silenciado ? 'Activar sonido' : 'Silenciar';
  }
}
