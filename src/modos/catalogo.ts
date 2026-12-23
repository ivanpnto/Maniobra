import type { Modo } from '../base/modo';

export interface FichaModo {
  id: string;
  nombre: string;
  descripcion: string;
  /** Se descarga al abrirlo, no al entrar en la web. */
  cargar: () => Promise<{ crear: () => Modo }>;
}

/** El menú muestra lo que haya aquí: solo entran modos terminados. */
export const CATALOGO: FichaModo[] = [
  {
    id: 'imagen',
    nombre: 'Imagen',
    descripcion: 'Cambia cómo te ve la cámara',
    cargar: () => import('./imagen'),
  },
  {
    id: 'hechizos',
    nombre: 'Hechizos',
    descripcion: 'Lanza magia con las manos',
    cargar: () => import('./hechizos'),
  },
  {
    id: 'malabares',
    nombre: 'Malabares',
    descripcion: 'Que no caiga la pelota',
    cargar: () => import('./malabares'),
  },
  {
    id: 'marioneta',
    nombre: 'Marioneta',
    descripcion: 'Dale vida con los dedos',
    cargar: () => import('./marioneta'),
  },
];

// Los modos a medias se prueban con `npm run dev`, pero no llegan a la web publicada.
if (import.meta.env.DEV) {
  CATALOGO.push({
    id: 'pintura',
    nombre: 'Pintura',
    descripcion: 'Pinta en el aire con los dedos',
    cargar: () => import('./pintura'),
  });
}
