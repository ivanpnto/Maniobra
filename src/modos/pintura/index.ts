import type { Modo } from '../../base/modo';
import { Borrador } from './borrador';
import './estilos.css';
import { Fluido } from './fluido';
import { Pinceles } from './pinceles';

/** Milisegundos pintando antes de explicar cómo se borra, y lo que dura ese aviso. */
const APRENDER = 6000;
const RECORDAR = 9000;

export function crear(): Modo {
  const lienzo = document.createElement('canvas');
  lienzo.className = 'pintura-lienzo';
  const ayuda = document.createElement('p');
  ayuda.className = 'pintura-ayuda';
  ayuda.setAttribute('role', 'status');

  const pinceles = new Pinceles();
  const borrador = new Borrador();
  let fluido: Fluido | undefined;
  let video: HTMLVideoElement;
  let ultimaImagen = -1;
  let pintando = 0;
  let recordado = 0;

  return {
    iniciar(contexto) {
      video = contexto.video;
      fluido = new Fluido(lienzo);
      contexto.contenedor.append(lienzo, ayuda);
    },
    actualizar(manos, dt) {
      const pasos = pinceles.actualizar(manos, video.videoWidth / video.videoHeight, dt);
      borrador.actualizar(pinceles.punos, dt);
      for (const trazos of pasos) fluido?.avanzar(trazos, borrador.caida);
      if (pasos.some((trazos) => trazos.some((t) => t.pinta))) pintando += dt;
      const sabePintar = pintando > APRENDER;
      if (borrador.borrando) recordado = RECORDAR;
      else if (sabePintar) recordado += dt;
      ayuda.hidden = sabePintar && recordado >= RECORDAR;
      const texto = sabePintar
        ? 'Cierra los dos puños durante un segundo para borrar'
        : 'Mueve los dedos para pintar. Los que dobles no sueltan pintura';
      // Solo si cambia: el lector de pantalla repetiría el aviso en cada imagen.
      if (ayuda.textContent !== texto) ayuda.textContent = texto;
    },
    dibujar() {
      if (video.currentTime !== ultimaImagen) {
        fluido?.cargar(video);
        ultimaImagen = video.currentTime;
      }
      fluido?.dibujar(pinceles.yemas, borrador);
    },
    destruir() {
      fluido?.destruir();
    },
  };
}
