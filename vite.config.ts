import { defineConfig } from 'vite';

// Rutas relativas: la web funciona igual en localhost y en una subcarpeta de GitHub Pages.
export default defineConfig({ base: './' });
