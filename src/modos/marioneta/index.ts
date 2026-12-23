import type { Modo } from '../../base/modo';
import { zonaVisible } from '../../base/puntero';
import { dibujarMarioneta } from './dibujo';
import './estilos.css';
import { Marionetas, type MarionetaVisible } from './marionetas';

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
  let video: HTMLVideoElement;

  return {
    iniciar(contexto) {
      video = contexto.video;
      contexto.contenedor.append(lienzo, ayuda);
    },
    actualizar(manos, dt) {
      const zona = zonaVisible(
        { ancho: video.videoWidth, alto: video.videoHeight },
        { ancho: innerWidth, alto: innerHeight },
      );
      const aspecto = video.videoWidth / video.videoHeight;
      visibles = marionetas.actualizar(manos, zona.abajo - 0.02, aspecto, dt);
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
    destruir() {},
  };
}
