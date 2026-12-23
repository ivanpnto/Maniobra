import type { Mano } from '../../base/manos';
import type { ContextoModo, Modo } from '../../base/modo';
import { aImagen, aVentana, type Medidas } from '../../base/puntero';
import { apunta, type Zona } from './arrastre';
import { Barra } from './barra';
import './estilos.css';
import { EFECTOS, Filtro, ORIGINAL, type Ajustes, type Efecto, type Marco } from './filtro';
import { esCierre, Estirado } from './estirado';

const NOMBRES: Record<Efecto, string> = {
  comic: 'Cómic',
  pixelado: 'Pixelado',
  termica: 'Térmica',
};

export function crear(): Modo {
  const lienzo = document.createElement('canvas');
  lienzo.className = 'imagen-lienzo';
  const brillo = new Barra('Brillo', 'izquierda');
  const saturacion = new Barra('Saturación', 'derecha');

  let efecto: Efecto | undefined;
  let viendoOriginal = false;
  let marco: Marco | undefined;
  /** Último tamaño del marco mientras las dos manos lo sujetan. */
  let estirando: Zona | undefined;
  const estirado = new Estirado();
  const borde = document.createElement('div');
  borde.className = 'imagen-marco';
  const ayuda = document.createElement('p');
  ayuda.className = 'imagen-ayuda';
  ayuda.setAttribute('role', 'status');

  const filtros = grupo('imagen-filtros');
  const botones = EFECTOS.map((e) => {
    const b = boton(NOMBRES[e], () => {
      // Pellizcar el filtro activo lo quita: no hace falta un botón «Ninguno».
      efecto = efecto === e ? undefined : e;
      viendoOriginal = false;
      marcar();
    });
    filtros.append(b);
    return b;
  });
  const acciones = grupo('imagen-acciones');
  const original = boton('Ver original', () => {
    viendoOriginal = !viendoOriginal;
    marcar();
  });
  const restablecer = boton('Restablecer', () => {
    brillo.restablecer();
    saturacion.restablecer();
    efecto = undefined;
    marco = undefined;
    estirado.soltar();
    viendoOriginal = false;
    marcar();
  });
  acciones.append(original, restablecer);

  function marcar(): void {
    botones.forEach((b, i) => b.setAttribute('aria-pressed', String(EFECTOS[i] === efecto)));
    original.setAttribute('aria-pressed', String(viendoOriginal));
  }
  marcar();

  function actualizarMarco(manos: readonly Mano[]): void {
    const controles = [...contenedor.querySelectorAll('button, .barra')].map((c) =>
      c.getBoundingClientRect(),
    );
    const zona = estirado.actualizar(manos, (m) => !controles.some((c) => apunta(m, c)));
    const imagen = { ancho: video.videoWidth, alto: video.videoHeight };
    const ventana = { ancho: innerWidth, alto: innerHeight };
    if (zona) {
      if (!estirando) {
        // Sin filtro no se vería nada dentro del marco.
        efecto ??= 'comic';
        viendoOriginal = false;
        marcar();
      }
      marco = aMarco(zona, imagen, ventana);
    } else if (estirando && esCierre(estirando, ventana.alto)) {
      marco = undefined;
    }
    estirando = zona;

    const seVe = marco !== undefined && !viendoOriginal && efecto !== undefined;
    const texto = seVe
      ? 'Para quitar el marco, pellizca con las dos manos y júntalas'
      : 'Pellizca en el aire con las dos manos y sepáralas';
    if (ayuda.textContent !== texto) ayuda.textContent = texto;
    borde.hidden = !seVe;
    borde.classList.toggle('sujeto', zona !== undefined);
    if (!marco) return;
    // Al reflejar la imagen, su lado derecho queda a la izquierda de la ventana.
    const a = aVentana({ x: marco.x1, y: marco.y0 }, imagen, ventana);
    const b = aVentana({ x: marco.x0, y: marco.y1 }, imagen, ventana);
    borde.style.translate = `${a.x}px ${a.y}px`;
    borde.style.width = `${b.x - a.x}px`;
    borde.style.height = `${b.y - a.y}px`;
  }

  let contenedor: HTMLElement;
  let filtro: Filtro | undefined;
  let video: HTMLVideoElement;
  let calidad: ContextoModo['calidad'];
  let ultimaImagen = -1;
  let dibujados = ORIGINAL;

  return {
    iniciar(contexto) {
      ({ video, contenedor, calidad } = contexto);
      filtro = new Filtro(lienzo);
      contenedor.append(
        lienzo,
        borde,
        ayuda,
        brillo.elemento,
        saturacion.elemento,
        filtros,
        acciones,
      );
    },
    actualizar(manos) {
      brillo.actualizar(manos);
      saturacion.actualizar(manos);
      actualizarMarco(manos);
    },
    dibujar() {
      const ajustes: Ajustes = viendoOriginal
        ? ORIGINAL
        : { brillo: brillo.valor, saturacion: saturacion.valor, efecto, marco };
      const nueva = video.currentTime !== ultimaImagen;
      if (!filtro || (!nueva && iguales(ajustes, dibujados))) return;
      if (nueva) filtro.cargar(video, calidad.escala);
      ultimaImagen = video.currentTime;
      dibujados = ajustes;
      filtro.dibujar(ajustes);
    },
    destruir() {
      filtro?.destruir();
    },
  };
}

function iguales(a: Ajustes, b: Ajustes): boolean {
  return (
    a.brillo === b.brillo &&
    a.saturacion === b.saturacion &&
    a.efecto === b.efecto &&
    // Cada cambio crea un marco nuevo, así que basta con comparar la referencia.
    a.marco === b.marco
  );
}

function aMarco(zona: Zona, imagen: Medidas, ventana: Medidas): Marco {
  const a = aImagen({ x: zona.right, y: zona.top }, imagen, ventana);
  const b = aImagen({ x: zona.left, y: zona.bottom }, imagen, ventana);
  return { x0: a.x, y0: a.y, x1: b.x, y1: b.y };
}

function grupo(clase: string): HTMLElement {
  const elemento = document.createElement('div');
  elemento.className = clase;
  return elemento;
}

function boton(texto: string, alPulsar: () => void): HTMLButtonElement {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'imagen-boton';
  b.dataset.pellizco = '';
  b.textContent = texto;
  b.addEventListener('click', alPulsar);
  return b;
}
