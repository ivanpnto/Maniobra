import type { Modo } from '../../base/modo';
import { Escudos } from './escudos';
import './estilos.css';
import { Luz, type EscudoVisible } from './luz';

export function crear(): Modo {
  const lienzo = document.createElement('canvas');
  lienzo.className = 'hechizos-lienzo';
  const ayuda = document.createElement('p');
  ayuda.className = 'hechizos-ayuda';
  ayuda.textContent = 'Enseña la palma abierta a la cámara y mantenla quieta';

  const escudos = new Escudos();
  let visibles: readonly EscudoVisible[] = [];
  let video: HTMLVideoElement;
  let luz: Luz | undefined;
  let ultimaImagen = -1;
  let tiempo = 0;

  return {
    iniciar(contexto) {
      video = contexto.video;
      luz = new Luz(lienzo);
      contexto.contenedor.append(lienzo, ayuda);
    },
    actualizar(manos, dt) {
      tiempo += dt / 1000;
      visibles = escudos.actualizar(manos, video.videoWidth / video.videoHeight, dt);
      // Al conseguir el primero ya no hace falta la explicación.
      if (visibles.some((e) => e.fuerza === 1)) ayuda.hidden = true;
    },
    dibujar() {
      if (!luz) return;
      if (video.currentTime !== ultimaImagen) {
        luz.cargar(video);
        ultimaImagen = video.currentTime;
      }
      luz.dibujar(visibles, tiempo);
    },
    destruir() {
      luz?.destruir();
    },
  };
}
