import type { Modo } from '../../base/modo';
import { aVentana, zonaVisible } from '../../base/puntero';
import { Dibujo } from './dibujo';
import { Efectos } from './efectos';
import './estilos.css';
import { Juego, RADIO, type Suceso } from './juego';
import { guardar, leer } from './memoria';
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
  const volumen = document.createElement('button');
  volumen.type = 'button';
  volumen.className = 'malabares-sonido';
  // Se mantiene, no se pellizca: al jugar se pellizca por toda la pantalla.
  volumen.dataset.mantener = '';
  const rotulo = document.createElement('span');
  const indicacion = document.createElement('small');
  indicacion.textContent = 'Mantén el índice aquí';
  volumen.append(rotulo, indicacion);

  const juego = new Juego(Math.max(0, Number(leer('record')) || 0));
  const calma = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const efectos = new Efectos(adornos, calma);
  let guardado = juego.record;
  let silencio = leer('silencio') === 'si';
  let video: HTMLVideoElement;
  let dibujo: Dibujo | undefined;
  let sonido: Sonido | undefined;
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
    // Solo entre rondas: jugando, una mano en alto lo pulsaría sin querer.
    volumen.hidden = !sonido || fase !== 'espera';
  }

  function rotularVolumen(): void {
    rotulo.textContent = silencio ? 'Activar sonido' : 'Silenciar';
  }
  rotularVolumen();

  function reaccionar(s: Suceso): void {
    if (s.tipo === 'record') return sonido?.record();
    if (s.tipo === 'fin') {
      // El confeti espera al final: durante la ronda taparía las pelotas.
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
        // Con récord, el cartel grande es el de celebrarlo.
        efectos.caer(lugar, radio, s.pelota, s.primera && !juego.superado);
        sonido?.caer(lado);
        break;
    }
  }

  return {
    iniciar(contexto) {
      video = contexto.video;
      dibujo = new Dibujo(lienzo);
      try {
        sonido = new Sonido(silencio);
      } catch (error) {
        console.warn('Sin sonido: el navegador no lo permite.', error);
      }
      volumen.addEventListener('click', () => {
        silencio = !silencio;
        sonido?.silenciar(silencio);
        guardar('silencio', silencio ? 'si' : 'no');
        rotularVolumen();
      });
      contexto.contenedor.append(lienzo, adornos, marcador, ayuda, volumen);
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
        guardar('record', String(guardado));
      }
      mostrar();
    },
    dibujar() {
      if (!dibujo) return;
      if (video.currentTime !== ultimaImagen) {
        dibujo.cargar(video);
        ultimaImagen = video.currentTime;
      }
      dibujo.dibujar(juego.pelotas, tiempo);
      efectos.dibujar();
    },
    destruir() {
      sonido?.destruir();
      dibujo?.destruir();
    },
  };
}

/** Solo si cambia: el lector de pantalla repetiría el mismo aviso en cada imagen. */
function escribir(elemento: HTMLElement, texto: string): void {
  if (elemento.textContent !== texto) elemento.textContent = texto;
}
