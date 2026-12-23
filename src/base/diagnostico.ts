import type { Calidad } from './calidad';
import { Medidor } from './medidor';

const DURACION = 30_000;
const NOMBRES = ['alta', 'media', 'baja'] as const;

/** Hidden panel (D key) to compare computers and keep an eye on the frame rate. */
export class Diagnostico {
  private readonly enVivo = new Medidor(1000);
  private medicion: { medidor: Medidor; inicio: number } | undefined;
  private manos = 0;
  private ultimoTexto = 0;
  private readonly datos: HTMLElement;
  private readonly resultado: HTMLElement;
  private readonly medir: HTMLButtonElement;
  private readonly copiar: HTMLButtonElement;

  constructor(
    private readonly panel: HTMLElement,
    private readonly video: HTMLVideoElement,
    private readonly procesador: string,
    private readonly calidad: Calidad,
  ) {
    this.datos = panel.querySelector('.datos')!;
    this.resultado = panel.querySelector('.resultado')!;
    this.medir = panel.querySelector('.medir')!;
    this.copiar = panel.querySelector('.copiar')!;
    this.medir.addEventListener('click', () => this.empezar());
    this.copiar.addEventListener('click', () => this.copiarResultado());
    // With the tab hidden, the browser stops painting and the measurement would be useless.
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && this.medicion) {
        this.terminar('Medición cancelada: la pestaña debe seguir visible los 30 segundos.');
      }
    });
  }

  alternar(): void {
    this.panel.hidden = !this.panel.hidden;
  }

  deteccion(instante: number, duracion: number, manos: number): void {
    this.manos = manos;
    this.enVivo.deteccion(instante, duracion, manos);
    this.medicion?.medidor.deteccion(instante, duracion, manos);
  }

  pintado(ahora: number): void {
    this.enVivo.pintado(ahora);
    this.medicion?.medidor.pintado(ahora);
    if (!this.panel.hidden && ahora - this.ultimoTexto > 250) {
      this.ultimoTexto = ahora;
      const r = this.enVivo.resumen();
      this.datos.textContent = [
        `Pantalla: ${r.pantalla.toFixed(0)} img/s`,
        `Cámara: ${r.camara.toFixed(0)} img/s`,
        `Detección: ${r.deteccionMedia.toFixed(1)} ms`,
        `Manos: ${this.manos}`,
        `Calidad: ${NOMBRES[this.calidad.nivel]}`,
      ].join('\n');
    }
    if (!this.medicion) return;
    const queda = DURACION - (ahora - this.medicion.inicio);
    if (queda > 0) this.medir.textContent = `Midiendo… ${Math.ceil(queda / 1000)} s`;
    else this.completar(this.medicion.medidor);
  }

  private empezar(): void {
    this.medicion = { medidor: new Medidor(), inicio: performance.now() };
    this.medir.disabled = true;
    this.resultado.hidden = this.copiar.hidden = true;
  }

  private completar(medidor: Medidor): void {
    const r = medidor.resumen();
    this.terminar(
      [
        `Pantalla: ${r.pantalla.toFixed(1)} img/s`,
        `Cámara: ${r.camara.toFixed(1)} img/s a ${this.video.videoWidth}×${this.video.videoHeight}`,
        `Detección: ${r.deteccionMedia.toFixed(1)} ms de media, ${r.deteccionP95.toFixed(1)} ms en el 95 %`,
        `Peor pausa: ${r.peorPausa.toFixed(0)} ms`,
        `Imágenes con mano: ${(r.conMano * 100).toFixed(0)} %`,
        `Calidad al terminar: ${NOMBRES[this.calidad.nivel]}`,
        `Procesador pedido: ${this.procesador}`,
        `Gráfica: ${nombreGrafica()}`,
        `Navegador: ${navigator.userAgent}`,
      ].join('\n'),
    );
    this.copiar.hidden = false;
  }

  private terminar(texto: string): void {
    this.medicion = undefined;
    this.medir.disabled = false;
    this.medir.textContent = 'Medir 30 segundos';
    this.resultado.textContent = texto;
    this.resultado.hidden = false;
  }

  private async copiarResultado(): Promise<void> {
    try {
      await navigator.clipboard.writeText(this.resultado.textContent ?? '');
      this.copiar.textContent = 'Copiado';
    } catch {
      this.copiar.textContent = 'No se pudo copiar: selecciona el texto';
    }
    setTimeout(() => (this.copiar.textContent = 'Copiar resultado'), 2000);
  }
}

/** Reveals whether the browser uses the integrated GPU or draws in software. */
function nombreGrafica(): string {
  const gl = document.createElement('canvas').getContext('webgl2');
  if (!gl) return 'sin WebGL 2';
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  return String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
}
