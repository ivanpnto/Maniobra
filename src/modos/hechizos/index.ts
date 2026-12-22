import type { Modo } from '../../base/modo';
import { Escudos } from './escudos';
import './estilos.css';
import { Fuegos } from './fuegos';
import { Luz, type EscudoVisible, type FuegoVisible, type RayoVisible } from './luz';
import { Rayos } from './rayos';

export function crear(): Modo {
  const lienzo = document.createElement('canvas');
  lienzo.className = 'hechizos-lienzo';
  const ayuda = document.createElement('p');
  ayuda.className = 'hechizos-ayuda';

  const escudos = new Escudos();
  const fuegos = new Fuegos();
  const rayos = new Rayos();
  let escudosVisibles: readonly EscudoVisible[] = [];
  let fuegosVisibles: readonly FuegoVisible[] = [];
  let rayosVisibles: readonly RayoVisible[] = [];
  /** Cada hechizo se explica hasta que sale por primera vez. */
  const pendientes = new Map([
    ['escudo', 'Escudo: enseña la palma abierta y mantenla quieta'],
    ['fuego', 'Fuego: cierra el puño segundo y medio y ábrelo'],
    ['rayo', 'Rayo: junta pulgar e índice en las dos manos y sepáralas'],
  ]);

  function aprender(hechizo?: string): void {
    if (hechizo && !pendientes.delete(hechizo)) return;
    ayuda.textContent = [...pendientes.values()].join('\n');
    ayuda.hidden = pendientes.size === 0;
  }
  aprender();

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
      const aspecto = video.videoWidth / video.videoHeight;
      fuegosVisibles = fuegos.actualizar(manos, aspecto, dt, (id) => rayos.ocupada(id));
      rayosVisibles = rayos.actualizar(manos, aspecto, dt, (id) => fuegos.ocupada(id));
      escudosVisibles = escudos.actualizar(
        manos, aspecto, dt, (id) => fuegos.ocupada(id) || rayos.ocupada(id),
      );
      if (escudosVisibles.some((e) => e.fuerza === 1)) aprender('escudo');
      if (fuegosVisibles.some((f) => f.fuerza === 1)) aprender('fuego');
      if (rayosVisibles.some((r) => r.fuerza === 1)) aprender('rayo');
    },
    dibujar() {
      if (!luz) return;
      if (video.currentTime !== ultimaImagen) {
        luz.cargar(video);
        ultimaImagen = video.currentTime;
      }
      luz.dibujar(escudosVisibles, fuegosVisibles, rayosVisibles, tiempo);
    },
    destruir() {
      luz?.destruir();
    },
  };
}
