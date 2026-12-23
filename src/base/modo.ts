import type { Calidad } from './calidad';
import type { Mano } from './manos';

export interface ContextoModo {
  /** The mode's own space. The base empties it on exit. */
  readonly contenedor: HTMLElement;
  /** The camera, to read its image. Opening and closing it is up to the base. */
  readonly video: HTMLVideoElement;
  /** How much can be spent on drawing. It changes on the fly: check it on every frame. */
  readonly calidad: Pick<Calidad, 'nivel' | 'escala'>;
  /** Aborted on exit. Useful for `addEventListener(…, { signal })` and `fetch`. */
  readonly senal: AbortSignal;
}

/** What a mode must fulfill. The base knows nothing else about it. */
export interface Modo {
  iniciar(contexto: ContextoModo): void | Promise<void>;
  /** Once per screen frame, with the visible hands and the elapsed milliseconds. */
  actualizar(manos: readonly Mano[], dt: number): void;
  dibujar(): void;
  /** Must stop everything the mode has started. */
  destruir(): void;
}
