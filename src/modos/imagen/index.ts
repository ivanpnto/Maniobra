import type { Modo } from '../../base/modo';

/** Provisional: solo demuestra que entrar y salir de un modo funciona. */
export function crear(): Modo {
  return {
    iniciar({ contenedor }) {
      const aviso = document.createElement('p');
      aviso.className = 'aviso-modo';
      aviso.textContent = 'Aquí irá el modo Imagen';
      contenedor.append(aviso);
    },
    actualizar() {},
    dibujar() {},
    destruir() {},
  };
}
