# Maniobra

Web para jugar y experimentar moviendo las manos ante la cámara, con un menú manejado con las manos y varios modos independientes.

**Estado:** el menú funciona. El primer modo, Imagen, está terminado: permite cambiar el brillo, la saturación y aplicar filtros de cómic, pixelado y cámara térmica simulada, a toda la imagen o solo dentro de un marco abierto con las dos manos. El segundo, Hechizos, está en desarrollo: por ahora tiene escudo, llama, rayo y disparo, a falta de afinarlos.

## Cómo se maneja

- **Elegir:** apunta con el índice y junta índice y pulgar.
- **Salir de un modo:** mantén el índice un segundo sobre **Salir**.
- **Hechizos:**
  - *Escudo:* enseña la palma abierta y mantenla quieta un segundo.
  - *Fuego:* cierra el puño segundo y medio para cargarlo y ábrelo para que prenda. Se apaga con otro puño, o si la palma deja de mirar a la cámara o hacia arriba.
  - *Rayo:* junta índice y pulgar en las dos manos y sepáralas.
  - *Disparo:* apunta de lado con el índice y el pulgar levantado, y bájalo para disparar. Con dos dedos sale más grande y lento. Rebota en los bordes y en el escudo de la otra mano.
- **Sin manos:** ratón, teclado y `Esc` hacen lo mismo.
- **Diagnóstico:** la tecla `D` muestra la fluidez y permite medirla durante 30 segundos.

## Ponerlo en marcha

Necesitas Git, [Node.js](https://nodejs.org) 22.12 o posterior y una cámara.

```sh
npm install
npm run dev
```

Abre la dirección que aparece en la terminal y acepta el aviso.

| Orden | Qué hace |
| --- | --- |
| `npm run dev` | Arranca la web en local |
| `npm test` | Ejecuta las pruebas |
| `npm run build` | Comprueba los tipos y genera la web en `dist/` |

## Cómo está hecho

- `src/base/` contiene lo común: cámara, detección, gestos, cursor y diagnóstico.
- `src/menu/` dibuja el menú a partir de `src/modos/catalogo.ts`.
- `src/modos/` tiene una carpeta por modo. Todos cumplen el contrato de `src/base/modo.ts`.

Algunas decisiones:

- **Los modos no se conocen entre sí.** Una prueba falla si uno importa código de otro, de la cámara o de MediaPipe.
- **Solo `detector.ts` conoce MediaPipe.** Puede cambiarse o moverse a un worker sin tocar el resto.
- **Cada mano tiene memoria.** MediaPipe puede confundir izquierda y derecha al moverlas rápido, así que `seguimiento.ts` empareja cada mano con su posición y velocidad anteriores.
- **El pellizco usa dos umbrales y se mide en tamaños de palma.** Así no parpadea ni depende de la distancia a la cámara.
- **Los botones son HTML normal.** La mano acaba en un clic, por lo que ratón y teclado funcionan sin código aparte.

El modelo de detección está en el repositorio y el motor se copia desde `node_modules`. Así todos los equipos usan las mismas versiones.

## Privacidad

El vídeo se procesa en el equipo y no se envía a ningún sitio. MediaPipe envía a Google [métricas de rendimiento y uso](https://goo.gle/mediapipe-privacy), por lo que la web pide aceptarlo antes de cargarlo.

## Componentes de terceros

[MediaPipe Tasks Vision](https://www.npmjs.com/package/@mediapipe/tasks-vision) y su modelo Hand Landmarker, de Google, con licencia Apache 2.0.
