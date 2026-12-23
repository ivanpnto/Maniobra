import type { Modo } from '../../base/modo';
import './estilos.css';
import { Fluido } from './fluido';
import { Pinceles } from './pinceles';

/** Milisegundos pintando hasta que la ayuda sobra. */
const APRENDER = 6000;

export function crear(): Modo {
  const lienzo = document.createElement('canvas');
  lienzo.className = 'pintura-lienzo';
  const ayuda = document.createElement('p');
  ayuda.className = 'pintura-ayuda';
  ayuda.setAttribute('role', 'status');
  ayuda.textContent = 'Mueve los dedos para pintar. Los que dobles no sueltan pintura';

  const pinceles = new Pinceles();
  let fluido: Fluido | undefined;
  let video: HTMLVideoElement;
  let ultimaImagen = -1;
  let pintando = 0;

  return {
    iniciar(contexto) {
      video = contexto.video;
      fluido = new Fluido(lienzo);
      contexto.contenedor.append(lienzo, ayuda);
    },
    actualizar(manos, dt) {
      const pasos = pinceles.actualizar(manos, video.videoWidth / video.videoHeight, dt);
      for (const trazos of pasos) fluido?.avanzar(trazos);
      if (pasos.some((trazos) => trazos.some((t) => t.pinta))) pintando += dt;
      ayuda.hidden = pintando > APRENDER;
    },
    dibujar() {
      if (video.currentTime !== ultimaImagen) {
        fluido?.cargar(video);
        ultimaImagen = video.currentTime;
      }
      fluido?.dibujar(pinceles.yemas);
    },
    destruir() {
      fluido?.destruir();
    },
  };
}
