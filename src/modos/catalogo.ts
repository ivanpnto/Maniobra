import type { Modo } from '../base/modo';

export interface FichaModo {
  id: string;
  nombre: string;
  descripcion: string;
  /** Downloaded when opened, not when entering the site. */
  cargar: () => Promise<{ crear: () => Modo }>;
}

/** The menu shows whatever is here: only finished modes go in. */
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
  {
    id: 'pintura',
    nombre: 'Pintura',
    descripcion: 'Pinta en el aire con los dedos',
    cargar: () => import('./pintura'),
  },
];
