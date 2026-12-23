import { Altavoz } from '../../base/altavoz';
import { BotonSonido } from '../../base/boton-sonido';
import type { ContextoModo, Modo } from '../../base/modo';
import { aVentana, zonaVisible } from '../../base/puntero';
import { dibujarMarioneta } from './dibujo';
import { dibujarSombra, Escenario, FONDO_SUELO, type Luz, type Vista } from './escenario';
import './estilos.css';
import { medirTirones, senala } from './hilos';
import { Marionetas, type MarionetaVisible } from './marionetas';
import { dibujarPalmada, Palmadas, type Palmada } from './palmada';
import { Sonido } from './sonido';

/** Filas del lienzo como mucho, según la calidad. En una pantalla 4K, más no se distinguen. */
const FILAS = [1440, 810, 600] as const;

export function crear(): Modo {
  const lienzo = document.createElement('canvas');
  lienzo.className = 'marioneta-lienzo';
  const ctx = lienzo.getContext('2d', { alpha: false })!;
  const ayuda = document.createElement('p');
  ayuda.className = 'marioneta-ayuda';
  ayuda.setAttribute('role', 'status');

  const marionetas = new Marionetas();
  const palmadas = new Palmadas();
  const escenario = new Escenario(matchMedia('(prefers-reduced-motion: reduce)').matches);
  let visibles: readonly MarionetaVisible[] = [];
  let destellos: readonly Palmada[] = [];
  let luces: Luz[] = [];
  let suelo = 1;
  /** Al dejarla caer una vez ya se sabe todo, y la ayuda taparía el suelo. */
  let aprendido = false;
  let altavoz: Altavoz | undefined;
  let sonido: Sonido | undefined;
  let volumen: BotonSonido | undefined;
  let video: HTMLVideoElement;
  let calidad: ContextoModo['calidad'];

  return {
    iniciar(contexto) {
      ({ video, calidad } = contexto);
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
      suelo = zona.abajo - FONDO_SUELO;
      const lecturas = manos.map((mano) => medirTirones(mano, aspecto));
      luces = lecturas.map(({ x, y, tamano }) => ({ x, y, radio: tamano * 2.1 }));
      visibles = marionetas.actualizar(manos, suelo, aspecto, dt);
      destellos = palmadas.actualizar(visibles, dt);
      escenario.actualizar(visibles, dt);
      const lado = (x: number) =>
        (aVentana({ x: x / aspecto, y: 0 }, imagen, ventana).x / innerWidth) * 2 - 1;
      for (const m of visibles) sonido?.tocar(m, lado(m.puntos.cabeza.x), dt);
      for (const p of palmadas.nuevas) sonido?.palmada(lado(p.x));
      // Se juega con las manos en alto, justo donde está el botón: solo obedece si se señala.
      volumen?.conManos(
        manos.length === 0 || lecturas.some(senala),
      );
      aprendido ||= manos.length > 0 && visibles.some((m) => m.suelta);
      ayuda.hidden = aprendido && visibles.length > 0;
      const texto = visibles.length
        ? 'Baja y sube el índice o el meñique para mover los brazos. Cierra el puño para dejarla caer'
        : 'Levanta una mano abierta';
      // Solo si cambia: el lector de pantalla repetiría el aviso en cada imagen.
      if (ayuda.textContent !== texto) ayuda.textContent = texto;
    },
    dibujar() {
      const densidad = Math.min(devicePixelRatio, 2, FILAS[calidad.nivel] / innerHeight);
      const ancho = Math.round(innerWidth * densidad);
      const alto = Math.round(innerHeight * densidad);
      if (lienzo.width !== ancho || lienzo.height !== alto) {
        lienzo.width = ancho;
        lienzo.height = alto;
      }
      // La unidad pasa a ser el alto de la imagen, en espejo y recortada para llenar la ventana.
      const aspecto = video.videoWidth / video.videoHeight;
      const escala = Math.max(ancho / aspecto, alto);
      const vista: Vista = {
        ancho, alto, escala, x: (ancho + aspecto * escala) / 2, y: (alto - escala) / 2,
      };
      const enImagen = () => ctx.setTransform(-escala, 0, 0, escala, vista.x, vista.y);
      const enVentana = () => ctx.setTransform(1, 0, 0, 1, 0, 0);
      enImagen();
      ctx.drawImage(video, 0, 0, aspecto, 1);
      enVentana();
      escenario.fondo(ctx, vista, suelo, luces);
      enImagen();
      for (const m of visibles) dibujarSombra(ctx, m, suelo);
      for (const m of visibles) dibujarMarioneta(ctx, m);
      for (const p of destellos) dibujarPalmada(ctx, p);
      enVentana();
      escenario.marco(ctx, vista);
    },
    destruir() {
      altavoz?.destruir();
    },
  };
}
