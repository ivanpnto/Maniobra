import { alPerderCamara } from './base/camara';
import { Calidad } from './base/calidad';
import type { Detector } from './base/detector';
import { Diagnostico } from './base/diagnostico';
import { COLORES, dibujarSombra, resaltarManos } from './base/dibujo';
import { avisoGrafica, dibujaPorSoftware } from './base/grafica';
import { Interaccion } from './base/interaccion';
import { Manos, type Mano } from './base/manos';
import type { Modo } from './base/modo';
import type { Lado } from './base/seguimiento';
import { crearMenu } from './menu/menu';
import { CATALOGO, type FichaModo } from './modos/catalogo';

/** Tras una pausa larga (pestaña oculta) no se intenta recuperar el tiempo perdido. */
const DT_MAXIMO = 100;

export function arrancar(raiz: HTMLElement, video: HTMLVideoElement, detector: Detector): void {
  const $ = <T extends HTMLElement>(selector: string) => raiz.querySelector<T>(selector)!;
  const ctx = $<HTMLCanvasElement>('#lienzo').getContext('2d')!;
  const sombra = $<HTMLCanvasElement>('#sombra').getContext('2d')!;
  const espacio = $('#modo');
  const salir = $<HTMLButtonElement>('#salir');
  const pista = $('#pista');
  const manos = new Manos();
  const interaccion = new Interaccion(raiz);
  const calidad = new Calidad(dibujaPorSoftware() ? 2 : 0);
  const diagnostico = new Diagnostico($('#diagnostico'), video, detector.procesador, calidad);
  const cursores: Record<Lado, HTMLElement> = {
    izquierda: crearCursor('izquierda'),
    derecha: crearCursor('derecha'),
  };
  raiz.append(...Object.values(cursores));

  let abierto: { modo: Modo; control: AbortController; listo: boolean } | undefined;

  function cerrar(aviso = ''): void {
    if (abierto) {
      const { modo, control } = abierto;
      abierto = undefined;
      control.abort();
      try {
        modo.destruir();
      } catch (error) {
        console.error('El modo no se cerró bien', error);
      }
    }
    espacio.replaceChildren();
    raiz.dataset.pantalla = 'menu';
    pista.textContent = aviso || 'Apunta con el índice y pellizca para elegir';
  }

  let abriendo = false;
  async function abrir(ficha: FichaModo): Promise<void> {
    if (abriendo || abierto) return;
    abriendo = true;
    try {
      const { crear } = await ficha.cargar();
      const actual = { modo: crear(), control: new AbortController(), listo: false };
      abierto = actual;
      raiz.dataset.pantalla = 'modo';
      await actual.modo.iniciar({
        contenedor: espacio, video, calidad, senal: actual.control.signal,
      });
      actual.listo = true;
      calidad.reiniciar();
    } catch (error) {
      console.error(error);
      cerrar(`No se ha podido abrir ${ficha.nombre}`);
    } finally {
      abriendo = false;
    }
  }

  $('#aviso').textContent = avisoGrafica();
  $('#menu-hueco').replaceWith(crearMenu(CATALOGO, abrir));
  salir.addEventListener('click', () => cerrar());
  addEventListener('keydown', (e) => {
    if (e.key === 'Escape') cerrar();
    if (e.key.toLowerCase() === 'd' && !e.repeat) diagnostico.alternar();
  });
  cerrar();
  // Sin esto la imagen se quedaría congelada sin ninguna explicación.
  alPerderCamara(video, () => cerrar('La cámara se ha desconectado. Conéctala y recarga la página'));

  let ultimaImagen = -1;
  let ultimaDeteccion = -Infinity;
  let anterior = performance.now();
  const paso = (ahora: number) => {
    requestAnimationFrame(paso);
    calidad.imagen(Math.max(0, ahora - anterior));
    const dt = Math.min(DT_MAXIMO, Math.max(0, ahora - anterior));
    anterior = ahora;

    // La pantalla suele ir más rápida que la cámara: cada imagen se analiza como mucho una vez.
    const imagenNueva =
      video.currentTime !== ultimaImagen && video.readyState >= video.HAVE_CURRENT_DATA;
    if (imagenNueva) {
      ultimaImagen = video.currentTime;
      const imagen = { ancho: video.videoWidth, alto: video.videoHeight };
      if (ctx.canvas.width !== imagen.ancho || ctx.canvas.height !== imagen.alto) {
        ctx.canvas.width = imagen.ancho;
        ctx.canvas.height = imagen.alto;
        sombra.canvas.width = 160;
        sombra.canvas.height = Math.round((160 * imagen.alto) / imagen.ancho);
      }
      if (ahora - ultimaDeteccion >= calidad.descanso) {
        ultimaDeteccion = ahora;
        const inicio = performance.now();
        const detectadas = detector.detectar(video, inicio);
        diagnostico.deteccion(ahora, performance.now() - inicio, detectadas.length);
        manos.detectadas(detectadas, ahora, imagen, { ancho: innerWidth, alto: innerHeight });
      }
    }

    const visibles = manos.avanzar(dt, innerHeight);
    for (const [lado, cursor] of Object.entries(cursores)) {
      moverCursor(cursor, visibles.find((m) => m.lado === lado));
    }
    interaccion.actualizar(visibles, dt);
    if (abierto?.listo) {
      try {
        abierto.modo.actualizar(visibles, dt);
        abierto.modo.dibujar();
      } catch (error) {
        console.error(error);
        cerrar('El modo ha fallado y se ha cerrado');
      }
    }
    manos.consumir();
    if (imagenNueva) {
      const enMenu = abierto ? [] : visibles;
      dibujarSombra(sombra, enMenu);
      resaltarManos(ctx, video, enMenu);
    }
    diagnostico.pintado(ahora);
  };
  requestAnimationFrame(paso);
}

function crearCursor(lado: Lado): HTMLElement {
  const cursor = document.createElement('div');
  cursor.className = 'cursor';
  cursor.style.setProperty('--color', COLORES[lado]);
  return cursor;
}

function moverCursor(cursor: HTMLElement, mano: Mano | undefined): void {
  cursor.hidden = !mano;
  if (!mano) return;
  cursor.classList.toggle('cerrado', mano.pellizco);
  cursor.style.translate = `${mano.cursor.x}px ${mano.cursor.y}px`;
}
