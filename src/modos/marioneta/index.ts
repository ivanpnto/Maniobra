import { Altavoz } from '../../base/altavoz';
import { BotonSonido } from '../../base/boton-sonido';
import type { Modo } from '../../base/modo';
import { aVentana, zonaVisible } from '../../base/puntero';
import { dibujarMarioneta } from './dibujo';
import './estilos.css';
import { medirTirones, senala } from './hilos';
import { Marionetas, type MarionetaVisible } from './marionetas';
import { Sonido } from './sonido';

export function crear(): Modo {
  const lienzo = document.createElement('canvas');
  lienzo.className = 'marioneta-lienzo';
  const ctx = lienzo.getContext('2d', { alpha: false })!;
  const ayuda = document.createElement('p');
  ayuda.className = 'marioneta-ayuda';
  ayuda.setAttribute('role', 'status');

  const marionetas = new Marionetas();
  let visibles: readonly MarionetaVisible[] = [];
  /** Al dejarla caer una vez ya se sabe todo, y la ayuda taparía el suelo. */
  let aprendido = false;
  let altavoz: Altavoz | undefined;
  let sonido: Sonido | undefined;
  let volumen: BotonSonido | undefined;
  let video: HTMLVideoElement;

  return {
    iniciar(contexto) {
      video = contexto.video;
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
      const imagen = { ancho: video.videoWidth, alto: video.videoHeight };
      const ventana = { ancho: innerWidth, alto: innerHeight };
      const zona = zonaVisible(imagen, ventana);
      const aspecto = imagen.ancho / imagen.alto;
      visibles = marionetas.actualizar(manos, zona.abajo - 0.02, aspecto, dt);
      for (const m of visibles) {
        const x = aVentana({ x: m.puntos.cabeza.x / aspecto, y: 0 }, imagen, ventana).x;
        sonido?.tocar(m, (x / innerWidth) * 2 - 1, dt);
      }
      // Se juega con las manos en alto, justo donde está el botón: solo obedece si se señala.
      volumen?.conManos(
        manos.length === 0 || manos.some((mano) => senala(medirTirones(mano, aspecto))),
      );
      aprendido ||= manos.length > 0 && visibles.some((m) => m.suelta);
      ayuda.hidden = aprendido && visibles.length > 0;
      const texto = visibles.length
        ? 'Dobla un dedo para tirar de su hilo. Cierra el puño para dejarla caer'
        : 'Levanta una mano abierta';
      // Solo si cambia: el lector de pantalla repetiría el aviso en cada imagen.
      if (ayuda.textContent !== texto) ayuda.textContent = texto;
    },
    dibujar() {
      const densidad = Math.min(devicePixelRatio, 2);
      const ancho = Math.round(innerWidth * densidad);
      const alto = Math.round(innerHeight * densidad);
      if (lienzo.width !== ancho || lienzo.height !== alto) {
        lienzo.width = ancho;
        lienzo.height = alto;
      }
      // La unidad pasa a ser el alto de la imagen, en espejo y recortada para llenar la ventana.
      const aspecto = video.videoWidth / video.videoHeight;
      const escala = Math.max(ancho / aspecto, alto);
      ctx.setTransform(
        -escala, 0, 0, escala, (ancho + aspecto * escala) / 2, (alto - escala) / 2,
      );
      ctx.drawImage(video, 0, 0, aspecto, 1);
      for (const m of visibles) dibujarMarioneta(ctx, m);
    },
    destruir() {
      altavoz?.destruir();
    },
  };
}
