import { Altavoz } from '../../base/altavoz';
import { BotonSonido } from '../../base/boton-sonido';
import { guardar, leer } from '../../base/memoria';
import type { ContextoModo, Modo } from '../../base/modo';
import { aVentana, zonaVisible } from '../../base/puntero';
import { Dibujo } from './dibujo';
import { Efectos } from './efectos';
import './estilos.css';
import { Juego, RADIO, type Suceso } from './juego';
import { Sonido } from './sonido';

export function crear(): Modo {
  const lienzo = document.createElement('canvas');
  lienzo.className = 'malabares-lienzo';
  const adornos = document.createElement('canvas');
  adornos.className = 'malabares-efectos';
  const marcador = document.createElement('p');
  marcador.className = 'malabares-marcador';
  const cuenta = document.createElement('strong');
  const mejor = document.createElement('span');
  marcador.append(cuenta, mejor);
  const ayuda = document.createElement('p');
  ayuda.className = 'malabares-ayuda';
  ayuda.setAttribute('role', 'status');

  const juego = new Juego(Math.max(0, Number(leer('malabares.record')) || 0));
  const calma = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const efectos = new Efectos(adornos, calma);
  let guardado = juego.record;
  let video: HTMLVideoElement;
  let calidad: ContextoModo['calidad'];
  let dibujo: Dibujo | undefined;
  let altavoz: Altavoz | undefined;
  let sonido: Sonido | undefined;
  let volumen: BotonSonido | undefined;
  let ultimaImagen = -1;
  let tiempo = 0;

  function mostrar(): void {
    const { fase, capturas, record, superado } = juego;
    escribir(cuenta, String(capturas));
    escribir(mejor, record > 0 ? `Récord: ${record}` : '');
    marcador.classList.toggle('record', superado);
    let texto = '';
    if (fase === 'espera') texto = 'Pellizca la pelota para cogerla';
    else if (fase === 'caida') texto = superado ? `Nuevo récord: ${capturas}` : 'Se ha caído';
    else if (juego.pelotas.some((p) => p.estado === 'espera')) texto = '¡Otra pelota! Cógela antes de que caiga';
    else if (capturas === 0) texto = 'Lánzala hacia arriba abriendo los dedos y vuelve a cogerla';
    escribir(ayuda, texto);
    ayuda.hidden = texto === '';
    volumen?.conManos(fase === 'espera');
  }

  function reaccionar(s: Suceso): void {
    if (s.tipo === 'record') return sonido?.record();
    if (s.tipo === 'fin') {
      // The confetti waits until the end: during the round it would cover the balls.
      if (juego.superado) efectos.celebrar();
      return;
    }
    const imagen = { ancho: video.videoWidth, alto: video.videoHeight };
    const ventana = { ancho: innerWidth, alto: innerHeight };
    const en = (y: number) =>
      aVentana({ x: (s.x * imagen.alto) / imagen.ancho, y }, imagen, ventana);
    const lugar = en(s.y);
    const radio = en(s.y + RADIO).y - lugar.y;
    const lado = (lugar.x / innerWidth) * 2 - 1;
    switch (s.tipo) {
      case 'coger':
        efectos.coger(lugar, radio);
        sonido?.coger(juego.capturas, lado);
        if (s.cuenta && !calma) {
          cuenta.animate(
            [{ scale: 1 }, { scale: 1.45, rotate: '-6deg' }, { scale: 1 }],
            { duration: 240, easing: 'ease-out' },
          );
        }
        break;
      case 'lanzar':
        sonido?.lanzar(lado);
        break;
      case 'entrar':
        efectos.entrar(lugar, radio, s.pelota, juego.pelotas.length);
        sonido?.entrar();
        break;
      case 'caer':
        // With a record, the big sign is the one celebrating it.
        efectos.caer(lugar, radio, s.pelota, s.primera && !juego.superado);
        sonido?.caer(lado);
        break;
    }
  }

  return {
    iniciar(contexto) {
      ({ video, calidad } = contexto);
      dibujo = new Dibujo(lienzo);
      contexto.contenedor.append(lienzo, adornos, marcador, ayuda);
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
      const imagen = { ancho: video.videoWidth, alto: video.videoHeight };
      const zona = zonaVisible(imagen, { ancho: innerWidth, alto: innerHeight });
      juego.actualizar(manos, zona, imagen.ancho / imagen.alto, dt);
      efectos.actualizar(dt);
      juego.sucesos.forEach(reaccionar);
      if (juego.record > guardado) {
        guardado = juego.record;
        guardar('malabares.record', String(guardado));
      }
      mostrar();
    },
    dibujar() {
      if (!dibujo) return;
      if (video.currentTime !== ultimaImagen) {
        dibujo.cargar(video, calidad.escala);
        ultimaImagen = video.currentTime;
      }
      dibujo.dibujar(juego.pelotas, tiempo);
      efectos.dibujar();
    },
    destruir() {
      altavoz?.destruir();
      dibujo?.destruir();
    },
  };
}

/** Only if it changes: a screen reader would repeat the same notice on every frame. */
function escribir(elemento: HTMLElement, texto: string): void {
  if (elemento.textContent !== texto) elemento.textContent = texto;
}
