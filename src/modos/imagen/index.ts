import type { Modo } from '../../base/modo';
import { Barra } from './barra';
import './estilos.css';
import { Filtro } from './filtro';

export function crear(): Modo {
  const lienzo = document.createElement('canvas');
  lienzo.className = 'imagen-lienzo';
  const brillo = new Barra('Brillo');
  let filtro: Filtro | undefined;
  let video: HTMLVideoElement;
  let ultimaImagen = -1;
  let ultimoBrillo = 0;

  return {
    iniciar(contexto) {
      video = contexto.video;
      filtro = new Filtro(lienzo);
      contexto.contenedor.append(lienzo, brillo.elemento);
    },
    actualizar(manos) {
      brillo.actualizar(manos);
    },
    dibujar() {
      const nueva = video.currentTime !== ultimaImagen;
      if (!filtro || (!nueva && brillo.valor === ultimoBrillo)) return;
      if (nueva) filtro.cargar(video);
      ultimaImagen = video.currentTime;
      ultimoBrillo = brillo.valor;
      filtro.dibujar({ brillo: brillo.valor });
    },
    destruir() {
      filtro?.destruir();
    },
  };
}
