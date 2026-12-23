import { Altavoz } from '../../base/altavoz';
import { BotonSonido } from '../../base/boton-sonido';
import { sobreBoton } from '../../base/interaccion';
import type { ContextoModo, Modo } from '../../base/modo';
import { aVentana } from '../../base/puntero';
import { Borrador } from './borrador';
import './estilos.css';
import { Fluido } from './fluido';
import { descargar } from './guardar';
import { Pinceles } from './pinceles';
import { Sonido } from './sonido';

/** Milliseconds painting before explaining how to erase, and how long the notices last. */
const APRENDER = 6000;
const RECORDAR = 9000;
const AVISO = 3000;

export function crear(): Modo {
  const lienzo = document.createElement('canvas');
  lienzo.className = 'pintura-lienzo';
  const ayuda = document.createElement('p');
  ayuda.className = 'pintura-ayuda';
  ayuda.setAttribute('role', 'status');
  const guardar = document.createElement('button');
  guardar.type = 'button';
  guardar.className = 'boton-modo pintura-guardar';
  guardar.dataset.mantener = '';
  const indicacion = document.createElement('small');
  indicacion.innerHTML = 'Mantén el puño<span class="de-sobra"> aquí</span>';
  guardar.append('Guardar', indicacion);

  const pinceles = new Pinceles();
  const borrador = new Borrador();
  let fluido: Fluido | undefined;
  let altavoz: Altavoz | undefined;
  let sonido: Sonido | undefined;
  let video: HTMLVideoElement;
  let calidad: ContextoModo['calidad'];
  let ultimaImagen = -1;
  let pintando = 0;
  let recordado = 0;
  let hayPintura = false;
  let pedido = false;
  let aviso = '';
  let quedaAviso = 0;

  function avisar(texto: string): void {
    aviso = texto;
    quedaAviso = AVISO;
  }

  function mostrarAyuda(): void {
    const sabePintar = pintando > APRENDER;
    let texto = '';
    if (quedaAviso > 0) texto = aviso;
    else if (!sabePintar) texto = 'Mueve los dedos para pintar. Los que dobles no sueltan pintura';
    else if (recordado < RECORDAR) texto = 'Cierra los dos puños durante un segundo para borrar';
    ayuda.hidden = texto === '';
    // Only if it changes: a screen reader would repeat the notice on every frame.
    if (ayuda.textContent !== texto) ayuda.textContent = texto;
  }

  return {
    iniciar(contexto) {
      ({ video, calidad } = contexto);
      fluido = new Fluido(lienzo);
      contexto.contenedor.append(lienzo, ayuda, guardar);
      guardar.addEventListener('click', () => {
        if (hayPintura) pedido = true;
        else avisar('Pinta algo antes de guardar');
      });
      try {
        altavoz = new Altavoz();
        sonido = new Sonido(altavoz);
        contexto.contenedor.append(new BotonSonido(altavoz).elemento);
      } catch (error) {
        console.warn('Sin sonido: el navegador no lo permite.', error);
      }
    },
    actualizar(manos, dt) {
      const imagen = { ancho: video.videoWidth, alto: video.videoHeight };
      const aspecto = imagen.ancho / imagen.alto;
      // A hand about to press a button does not paint underneath it.
      const pasos = pinceles.actualizar(
        manos.filter((mano) => !sobreBoton(mano.cursor)),
        aspecto,
        dt,
      );
      const antes = borrador.borrando;
      borrador.actualizar(pinceles.punos, dt);
      if (borrador.borrando && !antes) {
        sonido?.borrar();
        recordado = RECORDAR;
        hayPintura = false;
      }
      for (const trazos of pasos) fluido?.avanzar(trazos, borrador.caida);
      if (pasos.flat().some((t) => t.pinta)) {
        pintando += dt;
        hayPintura = true;
      }
      if (pintando > APRENDER) recordado += dt;
      quedaAviso -= dt;
      const ventana = { ancho: innerWidth, alto: innerHeight };
      const enLado = (x: number) =>
        (aVentana({ x: x / aspecto, y: 0 }, imagen, ventana).x / innerWidth) * 2 - 1;
      sonido?.mover(pasos, enLado, dt);
      mostrarAyuda();
    },
    dibujar() {
      if (!fluido) return;
      if (video.currentTime !== ultimaImagen) {
        fluido.cargar(video, calidad);
        ultimaImagen = video.currentTime;
      }
      if (pedido) {
        // Here and not in the click: the normal view is drawn on top right away, with no flicker.
        pedido = false;
        fluido.retratar(descargar);
        sonido?.guardar();
        avisar('Dibujo guardado en tus descargas');
      }
      fluido.dibujar(pinceles.yemas, borrador);
    },
    destruir() {
      altavoz?.destruir();
      fluido?.destruir();
    },
  };
}
