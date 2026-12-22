import type { Modo } from '../../base/modo';
import { Barra } from './barra';
import './estilos.css';
import { Filtro, type Ajustes } from './filtro';

export function crear(): Modo {
  const lienzo = document.createElement('canvas');
  lienzo.className = 'imagen-lienzo';
  const brillo = new Barra('Brillo', 'izquierda');
  const saturacion = new Barra('Saturación', 'derecha');
  let filtro: Filtro | undefined;
  let video: HTMLVideoElement;
  let ultimaImagen = -1;
  let dibujados: Ajustes = { brillo: 0, saturacion: 0 };

  return {
    iniciar(contexto) {
      video = contexto.video;
      filtro = new Filtro(lienzo);
      contexto.contenedor.append(lienzo, brillo.elemento, saturacion.elemento);
    },
    actualizar(manos) {
      brillo.actualizar(manos);
      saturacion.actualizar(manos);
    },
    dibujar() {
      const ajustes: Ajustes = { brillo: brillo.valor, saturacion: saturacion.valor };
      const nueva = video.currentTime !== ultimaImagen;
      const cambian =
        ajustes.brillo !== dibujados.brillo || ajustes.saturacion !== dibujados.saturacion;
      if (!filtro || (!nueva && !cambian)) return;
      if (nueva) filtro.cargar(video);
      ultimaImagen = video.currentTime;
      dibujados = ajustes;
      filtro.dibujar(ajustes);
    },
    destruir() {
      filtro?.destruir();
    },
  };
}
