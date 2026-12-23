import type { Calidad } from './calidad';
import type { Mano } from './manos';

export interface ContextoModo {
  /** Espacio propio del modo. La base lo vacía al salir. */
  readonly contenedor: HTMLElement;
  /** La cámara, para leer su imagen. Abrirla y cerrarla es cosa de la base. */
  readonly video: HTMLVideoElement;
  /** Cuánto se puede gastar en dibujar. Cambia sobre la marcha: hay que mirarla en cada imagen. */
  readonly calidad: Pick<Calidad, 'nivel' | 'escala'>;
  /** Se cancela al salir. Sirve para `addEventListener(…, { signal })` y `fetch`. */
  readonly senal: AbortSignal;
}

/** Lo que debe cumplir un modo. La base no sabe nada más de él. */
export interface Modo {
  iniciar(contexto: ContextoModo): void | Promise<void>;
  /** Una vez por imagen de pantalla, con las manos visibles y los milisegundos pasados. */
  actualizar(manos: readonly Mano[], dt: number): void;
  dibujar(): void;
  /** Debe parar todo lo que el modo haya puesto en marcha. */
  destruir(): void;
}
