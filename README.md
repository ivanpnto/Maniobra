# Maniobra

Web para jugar y experimentar moviendo las manos ante la cámara. Tendrá un menú manejado con las manos y varios modos independientes.

**Estado:** prueba de cámara. Comprueba si un equipo detecta las manos con fluidez antes de construir el menú.

## Ponerlo en marcha

Necesitas Git, [Node.js](https://nodejs.org) 22.12 o posterior y una cámara.

```sh
npm install
npm run dev
```

Abre la dirección que aparece en la terminal, acepta el aviso y pulsa **Medir 30 segundos** con las manos a la vista.

| Orden | Qué hace |
| --- | --- |
| `npm run dev` | Arranca la web en local |
| `npm test` | Ejecuta las pruebas |
| `npm run build` | Comprueba los tipos y genera la web en `dist/` |

## Cómo está hecho

- `src/base/camara.ts` abre la cámara y explica los fallos.
- `src/base/detector.ts` es el único archivo que conoce MediaPipe. Puede cambiarse o moverse a un worker sin tocar el resto.
- `src/base/medidor.ts` calcula la fluidez. No depende del navegador, así que se prueba sin cámara.
- `src/base/dibujo.ts` pinta los 21 puntos de cada mano.

El modelo de detección está en el repositorio y el motor se copia desde `node_modules`. Así todos los equipos usan las mismas versiones.

## Privacidad

El vídeo se procesa en el equipo y no se envía a ningún sitio. MediaPipe envía a Google [métricas de rendimiento y uso](https://goo.gle/mediapipe-privacy), por lo que la web pide aceptarlo antes de cargarlo.

## Componentes de terceros

[MediaPipe Tasks Vision](https://www.npmjs.com/package/@mediapipe/tasks-vision) y su modelo Hand Landmarker, de Google, con licencia Apache 2.0.
