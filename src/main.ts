import { abrirCamara, cerrarCamara, explicarFallo } from './base/camara';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const video = $<HTMLVideoElement>('video');
const estado = $('estado');
const empezar = $<HTMLButtonElement>('empezar');

$('tactil').hidden = !matchMedia('(pointer: coarse)').matches;

empezar.addEventListener('click', async () => {
  empezar.disabled = true;
  try {
    estado.textContent = 'Esperando permiso para la cámara…';
    await abrirCamara(video);
    estado.textContent = 'Cargando el detector de manos (unos 22 MB la primera vez)…';
    // Imported here so that MediaPipe is not loaded before the notice is accepted.
    const [{ crearDetector }, { arrancar }] = await Promise.all([
      import('./base/detector'),
      import('./app'),
    ]);
    const detector = await crearDetector();
    $('inicio').hidden = true;
    $('app').hidden = false;
    arrancar($('app'), video, detector);
  } catch (error) {
    console.error(error);
    cerrarCamara(video);
    estado.textContent = explicarFallo(error);
    empezar.disabled = false;
  }
});
