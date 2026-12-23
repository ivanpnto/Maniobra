import { Altavoz } from '../../base/altavoz';
import { BotonSonido } from '../../base/boton-sonido';
import type { ContextoModo, Modo } from '../../base/modo';
import { aVentana, zonaVisible } from '../../base/puntero';
import { Balas } from './balas';
import { Escudos } from './escudos';
import './estilos.css';
import { Fuegos } from './fuegos';
import { Luz, type BalaVisible, type Escena } from './luz';
import { Pistolas, type Pistola } from './pistola';
import { Rayos } from './rayos';
import { Sonido } from './sonido';

export function crear(): Modo {
  const lienzo = document.createElement('canvas');
  lienzo.className = 'hechizos-lienzo';
  const ayuda = document.createElement('p');
  ayuda.className = 'hechizos-ayuda';
  ayuda.setAttribute('role', 'status');

  const escudos = new Escudos();
  const fuegos = new Fuegos();
  const rayos = new Rayos();
  const pistolas = new Pistolas();
  const balas = new Balas();
  const escena: Escena = { escudos: [], fuegos: [], rayos: [], balas: [], impactos: [] };
  /** Each spell is explained until it is cast for the first time. */
  const pendientes = new Map([
    ['escudo', 'Escudo: enseña la palma abierta y mantenla quieta'],
    ['fuego', 'Fuego: cierra el puño segundo y medio y ábrelo'],
    ['rayo', 'Rayo: junta pulgar e índice en las dos manos y sepáralas'],
    ['disparo', 'Disparo: apunta de lado con el pulgar levantado y bájalo'],
  ]);

  function aprender(hechizo?: string): void {
    if (hechizo && !pendientes.delete(hechizo)) return;
    ayuda.replaceChildren(
      ...[...pendientes.values()].map((texto) => {
        const linea = document.createElement('span');
        linea.textContent = texto;
        return linea;
      }),
    );
    ayuda.hidden = pendientes.size === 0;
  }
  aprender();

  let video: HTMLVideoElement;
  let calidad: ContextoModo['calidad'];
  let luz: Luz | undefined;
  let altavoz: Altavoz | undefined;
  let sonido: Sonido | undefined;
  let volumen: BotonSonido | undefined;
  let ultimaImagen = -1;
  let tiempo = 0;

  return {
    iniciar(contexto) {
      ({ video, calidad } = contexto);
      luz = new Luz(lienzo);
      contexto.contenedor.append(lienzo, ayuda);
      try {
        altavoz = new Altavoz();
        sonido = new Sonido(altavoz);
        volumen = new BotonSonido(altavoz);
        contexto.contenedor.append(volumen.elemento);
      } catch (error) {
        console.warn('Sin sonido: el navegador no lo permite.', error);
      }
    },
    actualizar(manos, dt) {
      tiempo += dt / 1000;
      const aspecto = video.videoWidth / video.videoHeight;
      // Each hand holds a single spell: whichever is already under way wins.
      escena.fuegos = fuegos.actualizar(
        manos, aspecto, dt, (id) => rayos.ocupada(id) || pistolas.ocupada(id),
      );
      escena.rayos = rayos.actualizar(
        manos, aspecto, dt, (id) => fuegos.ocupada(id) || pistolas.ocupada(id),
      );
      const armas = pistolas.actualizar(
        manos, aspecto, dt, (id) => fuegos.ocupada(id) || rayos.ocupada(id),
      );
      escena.escudos = escudos.actualizar(
        manos, aspecto, dt,
        (id) => fuegos.ocupada(id) || rayos.ocupada(id) || pistolas.ocupada(id),
      );

      const imagen = { ancho: video.videoWidth, alto: video.videoHeight };
      const ventana = { ancho: innerWidth, alto: innerHeight };
      const zona = zonaVisible(imagen, ventana);
      const lado = (x: number) => (aVentana({ x, y: 0 }, imagen, ventana).x / innerWidth) * 2 - 1;
      const golpes = balas.actualizar(escena.escudos, zona, aspecto, dt);
      for (const g of golpes) escudos.golpear(g.id, g.angulo, g.fuerza);
      if (sonido) {
        for (const g of golpes) {
          const escudo = escena.escudos.find((e) => e.id === g.id);
          if (escudo) sonido.golpearEscudo(g, escudo.x, lado);
        }
        // Freshly cast: the others have already started to fade.
        for (const i of balas.impactos) if (i.fuerza === 1) sonido.rebotar(i, lado);
        sonido.sostener(escena, aspecto, tiempo, lado);
      }
      const disparos = armas.filter((p) => p.dispara);
      for (const p of disparos) {
        balas.disparar(p, escena.escudos, aspecto);
        sonido?.disparar(p, lado);
      }
      escena.balas = [...balas.visibles(aspecto), ...armas.filter((p) => p.armada).map(mira)];
      escena.impactos = balas.impactos;

      if (escena.escudos.some((e) => e.fuerza === 1)) aprender('escudo');
      if (escena.fuegos.some((f) => f.fuerza === 1)) aprender('fuego');
      if (escena.rayos.some((r) => r.fuerza === 1)) aprender('rayo');
      if (disparos.length > 0) aprender('disparo');
      const activos = [...escena.escudos, ...escena.fuegos, ...escena.rayos];
      volumen?.conManos(armas.length === 0 && !activos.some((h) => h.fuerza === 1));
    },
    dibujar() {
      if (!luz) return;
      if (video.currentTime !== ultimaImagen) {
        luz.cargar(video, calidad.escala);
        ultimaImagen = video.currentTime;
      }
      luz.dibujar(escena, tiempo);
    },
    destruir() {
      altavoz?.destruir();
      luz?.destruir();
    },
  };
}

/** A still bullet at the fingertip: a warning that lowering the thumb will shoot. */
function mira({ x, y, tamano, doble }: Pistola): BalaVisible {
  const punta = { x, y };
  return { a: punta, b: punta, grosor: tamano * (doble ? 0.32 : 0.18), fuerza: 0.7, cabeza: true };
}
