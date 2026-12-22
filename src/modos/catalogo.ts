import type { Modo } from '../base/modo';

export interface FichaModo {
  id: string;
  nombre: string;
  descripcion: string;
  /** Sin `cargar`, el modo aparece bloqueado en el menú. */
  cargar?: () => Promise<{ crear: () => Modo }>;
}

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
  { id: 'malabares', nombre: 'Malabares', descripcion: 'Que no caiga la pelota' },
  { id: 'mascota', nombre: 'Mascota', descripcion: 'Acaríciala y juega con ella' },
];
