import { abrirCamara, explicarFallo } from './base/camara';
import type { Detector, Mano } from './base/detector';
import { Medidor, type Resumen } from './base/medidor';

const DURACION_MEDICION = 30_000;

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const video = $<HTMLVideoElement>('video');
const lienzo = $<HTMLCanvasElement>('lienzo');
const estado = $('estado');
const empezar = $<HTMLButtonElement>('empezar');
const medir = $<HTMLButtonElement>('medir');
const resultado = $('resultado');
const copiar = $<HTMLButtonElement>('copiar');

let medicion: { medidor: Medidor; inicio: number } | undefined;

empezar.addEventListener('click', async () => {
  empezar.disabled = true;
  try {
    estado.textContent = 'Esperando permiso para la cámara…';
    await abrirCamara(video);
    estado.textContent = 'Cargando el detector de manos (unos 22 MB la primera vez)…';
    // Se importa aquí para que MediaPipe no se cargue antes de aceptar el aviso.
    const [{ crearDetector }, { dibujarManos }] = await Promise.all([
      import('./base/detector'),
      import('./base/dibujo'),
    ]);
    const detector = await crearDetector();
    $('inicio').hidden = true;
    $('prueba').hidden = false;
    ejecutar(detector, dibujarManos);
  } catch (error) {
    console.error(error);
    cerrarCamara();
    estado.textContent = explicarFallo(error);
    empezar.disabled = false;
  }
});

function cerrarCamara(): void {
  if (video.srcObject instanceof MediaStream) {
    video.srcObject.getTracks().forEach((pista) => pista.stop());
  }
  video.srcObject = null;
}

function ejecutar(detector: Detector, dibujar: (l: HTMLCanvasElement, m: Mano[]) => void): void {
  const enVivo = new Medidor(1000);
  let ultimaImagen = -1;
  let ultimoTexto = 0;
  let manos: Mano[] = [];

  const paso = (ahora: number) => {
    requestAnimationFrame(paso);

    // La pantalla suele ir más rápida que la cámara: solo se analiza cada imagen una vez.
    if (video.currentTime !== ultimaImagen && video.readyState >= video.HAVE_CURRENT_DATA) {
      ultimaImagen = video.currentTime;
      if (lienzo.width !== video.videoWidth || lienzo.height !== video.videoHeight) {
        lienzo.width = video.videoWidth;
        lienzo.height = video.videoHeight;
      }
      const inicio = performance.now();
      manos = detector.detectar(video, inicio);
      const duracion = performance.now() - inicio;
      dibujar(lienzo, manos);
      enVivo.deteccion(ahora, duracion, manos.length);
      medicion?.medidor.deteccion(ahora, duracion, manos.length);
    }
    enVivo.pintado(ahora);
    medicion?.medidor.pintado(ahora);

    if (ahora - ultimoTexto > 250) {
      ultimoTexto = ahora;
      mostrarEnVivo(enVivo.resumen(), manos.length);
    }
    if (medicion) avanzarMedicion(medicion, ahora, detector);
  };
  requestAnimationFrame(paso);
}

function mostrarEnVivo(r: Resumen, manos: number): void {
  $('d-pantalla').textContent = `${r.pantalla.toFixed(0)} img/s`;
  $('d-camara').textContent = `${r.camara.toFixed(0)} img/s`;
  $('d-deteccion').textContent = `${r.deteccionMedia.toFixed(1)} ms`;
  $('d-manos').textContent = String(manos);
}

medir.addEventListener('click', () => {
  medicion = { medidor: new Medidor(), inicio: performance.now() };
  medir.disabled = true;
  resultado.hidden = copiar.hidden = true;
});

// Con la pestaña oculta el navegador deja de pintar y la medición no valdría.
document.addEventListener('visibilitychange', () => {
  if (document.hidden && medicion) {
    terminarMedicion('Medición cancelada: la pestaña debe seguir visible los 30 segundos.');
  }
});

function avanzarMedicion(actual: NonNullable<typeof medicion>, ahora: number, detector: Detector): void {
  const queda = DURACION_MEDICION - (ahora - actual.inicio);
  if (queda > 0) {
    medir.textContent = `Midiendo… ${Math.ceil(queda / 1000)} s`;
    return;
  }
  const r = actual.medidor.resumen();
  terminarMedicion(
    [
      `Pantalla: ${r.pantalla.toFixed(1)} img/s`,
      `Cámara: ${r.camara.toFixed(1)} img/s a ${video.videoWidth}×${video.videoHeight}`,
      `Detección: ${r.deteccionMedia.toFixed(1)} ms de media, ${r.deteccionP95.toFixed(1)} ms en el 95 %`,
      `Peor pausa: ${r.peorPausa.toFixed(0)} ms`,
      `Imágenes con mano: ${(r.conMano * 100).toFixed(0)} %`,
      `Procesador pedido: ${detector.procesador}`,
      `Gráfica: ${nombreGrafica()}`,
      `Navegador: ${navigator.userAgent}`,
    ].join('\n'),
  );
  copiar.hidden = false;
}

function terminarMedicion(texto: string): void {
  medicion = undefined;
  medir.disabled = false;
  medir.textContent = 'Medir 30 segundos';
  resultado.textContent = texto;
  resultado.hidden = false;
}

copiar.addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(resultado.textContent ?? '');
    copiar.textContent = 'Copiado';
  } catch {
    copiar.textContent = 'No se pudo copiar: selecciona el texto';
  }
  setTimeout(() => (copiar.textContent = 'Copiar resultado'), 2000);
});

/** Delata si el navegador usa la gráfica integrada o dibuja por software. */
function nombreGrafica(): string {
  const gl = document.createElement('canvas').getContext('webgl2');
  if (!gl) return 'sin WebGL 2';
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  return String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
}
