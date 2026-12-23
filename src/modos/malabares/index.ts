import type { Modo } from '../../base/modo';
import { zonaVisible } from '../../base/puntero';
import { Dibujo } from './dibujo';
import './estilos.css';
import { Juego } from './juego';

const CLAVE = 'maniobra.malabares.record';

export function crear(): Modo {
  const lienzo = document.createElement('canvas');
  lienzo.className = 'malabares-lienzo';
  const marcador = document.createElement('p');
  marcador.className = 'malabares-marcador';
  const cuenta = document.createElement('strong');
  const mejor = document.createElement('span');
  marcador.append(cuenta, mejor);
  const ayuda = document.createElement('p');
  ayuda.className = 'malabares-ayuda';
  ayuda.setAttribute('role', 'status');

  const juego = new Juego(leerRecord());
  let guardado = juego.record;
  let video: HTMLVideoElement;
  let dibujo: Dibujo | undefined;
  let ultimaImagen = -1;
  let tiempo = 0;

  function mostrar(): void {
    const { fase, capturas, record, superado } = juego;
    escribir(cuenta, String(capturas));
    escribir(mejor, record > 0 ? `Récord: ${record}` : '');
    let texto = '';
    if (fase === 'espera') texto = 'Pellizca la pelota para cogerla';
    else if (fase === 'caida') texto = superado ? '¡Nuevo récord!' : 'Se ha caído';
    else if (juego.pelotas.some((p) => p.estado === 'espera')) texto = '¡Otra pelota! Cógela antes de que caiga';
    else if (capturas === 0) texto = 'Lánzala hacia arriba abriendo los dedos y vuelve a cogerla';
    escribir(ayuda, texto);
    ayuda.hidden = texto === '';
  }

  return {
    iniciar(contexto) {
      video = contexto.video;
      dibujo = new Dibujo(lienzo);
      contexto.contenedor.append(lienzo, marcador, ayuda);
    },
    actualizar(manos, dt) {
      tiempo += dt / 1000;
      const imagen = { ancho: video.videoWidth, alto: video.videoHeight };
      const zona = zonaVisible(imagen, { ancho: innerWidth, alto: innerHeight });
      juego.actualizar(manos, zona, imagen.ancho / imagen.alto, dt);
      if (juego.record > guardado) {
        guardado = juego.record;
        guardarRecord(guardado);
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
    },
    destruir() {
      dibujo?.destruir();
    },
  };
}

/** Solo si cambia: el lector de pantalla repetiría el mismo aviso en cada imagen. */
function escribir(elemento: HTMLElement, texto: string): void {
  if (elemento.textContent !== texto) elemento.textContent = texto;
}

// El navegador puede tener bloqueado el almacenamiento: se juega igual, sin récord guardado.
function leerRecord(): number {
  try {
    return Math.max(0, Number(localStorage.getItem(CLAVE)) || 0);
  } catch {
    return 0;
  }
}

function guardarRecord(record: number): void {
  try {
    localStorage.setItem(CLAVE, String(record));
  } catch {
    // Sin almacenamiento, el récord dura hasta salir del modo.
  }
}
