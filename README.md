# Maniobra

[![Pruebas](https://github.com/ivanpnto/Maniobra/actions/workflows/pruebas.yml/badge.svg)](https://github.com/ivanpnto/Maniobra/actions/workflows/pruebas.yml)
[![Licencia: MIT](https://img.shields.io/badge/licencia-MIT-blue.svg)](LICENSE)

Hechizos, malabares, marionetas, pintura y filtros de cámara que se manejan con las manos, en el navegador y sin mandos. Tras el primer clic, el ratón ya no hace falta.

**[Pruébalo en tu navegador](https://ivanpnto.github.io/Maniobra/)**: necesitas un ordenador con cámara, y la primera visita descarga unos 22 MB.

![Una mano invoca un escudo; la otra enciende una llama, dispara contra el escudo y las dos estiran un rayo](docs/demo.webp)

<sub>La web real, con manos y habitación generadas por ordenador en lugar de una cámara.</sub>

## Modos

### Hechizos

| Hechizo | Gesto |
| --- | --- |
| **Escudo** | Enseña la palma abierta y mantenla quieta un segundo. |
| **Fuego** | Cierra el puño segundo y medio y ábrelo. Se apaga con otro puño, o si la palma deja de mirar a la cámara o hacia arriba. |
| **Rayo** | Junta índice y pulgar en las dos manos y sepáralas. |
| **Disparo** | Apunta de lado con el índice y el pulgar levantado, y baja el pulgar. Con dos dedos sale más grande y lento. Rebota en los bordes y en el escudo de la otra mano. |

| Escudo y fuego | Disparo contra el escudo | Rayo |
| --- | --- | --- |
| ![Escudo azul en una mano y llama en la otra](docs/escudo-y-fuego.webp) | ![Un disparo verde rebota en el escudo](docs/disparo.webp) | ![Un rayo violeta une las dos manos](docs/rayo.webp) |

### Malabares

Pellizca la pelota para cogerla, lánzala hacia arriba abriendo los dedos y vuelve a cogerla. Cada 10 capturas seguidas entra otra pelota, hasta tres. Si cae una, acaba la ronda. El récord se guarda en el navegador.

| Tres pelotas | Pelota nueva | Récord |
| --- | --- | --- |
| ![Tres pelotas de dibujo animado en el aire](docs/malabares.webp) | ![Un cartel anuncia la segunda pelota](docs/malabares-pelota.webp) | ![Confeti al batir el récord](docs/malabares-record.webp) |

### Marioneta

Levanta una mano abierta y un esqueleto colgará de tus dedos. Con las dos manos salen dos.

| Gesto | Qué hace |
| --- | --- |
| **Levantar o bajar el índice o el meñique** | Levanta o baja un brazo. |
| **Doblar el pulgar o el anular** | Levanta una rodilla. |
| **Cerrar el puño** | La deja caer; al abrir la mano se vuelve a levantar. |
| **Acercar las dos marionetas con los índices levantados** | Se chocan las manos. |

Cada dedo toca una nota de xilófono y los huesos suenan al chocar contra las tablas.

| Función a dos manos | Choque de manos | Al cerrar el puño |
| --- | --- | --- |
| ![Dos esqueletos cuelgan de dos manos en un escenario con telón rojo](docs/marioneta.webp) | ![Los dos esqueletos se chocan las manos](docs/marioneta-choque.webp) | ![Un esqueleto caído sobre las tablas](docs/marioneta-caida.webp) |

### Pintura

Cada dedo suelta un color de pintura espesa que se empuja, se mezcla y hace remolinos. Al parar, el dibujo se queda quieto.

| Gesto | Qué hace |
| --- | --- |
| **Mover los dedos estirados** | Pintan. Con solo el índice, se dibuja una línea. |
| **Mover un puño** | Remueve la pintura sin añadir más. |
| **Cerrar los dos puños un segundo** | Borra: la pintura se escurre hacia abajo. |
| **Mantener el puño un segundo sobre Guardar** | Descarga el dibujo a 1920×1080, sin la imagen de la cámara. |

| Pintando | Al borrar | Dibujo guardado |
| --- | --- | --- |
| ![Dos manos dejan remolinos de pintura de colores](docs/pintura.webp) | ![La pintura se escurre bajo dos puños](docs/pintura-borrar.webp) | ![Remolinos de pintura sobre un fondo claro](docs/pintura-guardada.webp) |

### Imagen

Cambia el brillo y la saturación con dos barras y aplica un filtro de cómic, pixelado o cámara térmica simulada. Al pellizcar en el aire con las dos manos y separarlas se abre un marco, y el filtro solo actúa dentro.

| Menú | Marco con cómic | Marco con térmica |
| --- | --- | --- |
| ![Menú con las manos resaltadas](docs/menu.webp) | ![Filtro de cómic dentro del marco](docs/imagen-comic.webp) | ![Filtro térmico dentro del marco](docs/imagen-termica.webp) |

## Manejo

- **Elegir:** apunta con el índice y junta índice y pulgar.
- **Salir de un modo:** mantén el índice un segundo sobre **Salir**.
- **Sonido:** todos los modos suenan menos Imagen. Se silencian manteniendo el índice sobre **Silenciar**, y la web lo recuerda. En Marioneta hay que señalar con los otros tres dedos cerrados, porque se juega con las manos junto al botón.
- **Sin manos:** los menús y botones también funcionan con ratón y teclado, y `Esc` cierra el modo.
- **Diagnóstico:** la tecla `D` muestra la fluidez y permite medirla durante 30 segundos.

## Ponerlo en marcha

Necesitas Git, [Node.js](https://nodejs.org) 22.12 o posterior, una cámara y un navegador con WebGL 2.

```sh
git clone https://github.com/ivanpnto/Maniobra.git
cd Maniobra
npm install
npm run dev
```

Abre la dirección que aparece en la terminal y acepta el aviso.

| Orden | Qué hace |
| --- | --- |
| `npm run dev` | Arranca la web en local |
| `npm test` | Ejecuta las pruebas |
| `npm run build` | Comprueba los tipos y genera la web en `dist/` |

Cada cambio en `main` que pasa las pruebas se publica solo en GitHub Pages.

Está pensado para ordenador y probado en Windows con Edge, donde va a 60 imágenes por segundo con una GTX 1660 SUPER. En móvil no está probado. En equipos más lentos baja sola la calidad hasta ir fluida; la tecla `D` muestra en qué nivel está. Si aun así va a tirones, comprueba que el navegador tenga activada la aceleración por hardware: la web avisa cuando detecta que no la usa.

## Cómo funciona

```mermaid
flowchart LR
  camara[Cámara] --> detector[MediaPipe<br>21 puntos por mano]
  detector --> seguimiento[Seguimiento<br>qué mano es cuál]
  seguimiento --> manos[Manos<br>cursor y pellizco]
  manos --> menu[Menú y botones]
  manos --> modo[Modo abierto]
  camara --> modo
  modo --> webgl[WebGL 2]
```

| Carpeta | Contenido |
| --- | --- |
| `src/base/` | Lo común: cámara, detección, seguimiento, gestos, cursor, sonido y diagnóstico |
| `src/menu/` | El menú, generado a partir de `src/modos/catalogo.ts` |
| `src/modos/` | Una carpeta por modo; todos cumplen el contrato de `src/base/modo.ts` |
| `tests/` | Pruebas de gestos, seguimiento, física y aislamiento entre modos |

### Decisiones de diseño

- **Los modos no se conocen entre sí.** Una prueba falla si uno importa código de otro, de la cámara o de MediaPipe. Así se puede añadir o quitar un modo sin tocar el resto.
- **Solo `detector.ts` conoce MediaPipe.** Puede cambiarse o moverse a un *worker* sin que se entere nadie más.
- **Cada mano tiene memoria.** El detector puede confundir izquierda y derecha al moverlas rápido, así que cada una se empareja con su posición y velocidad anteriores.
- **Los gestos se miden en tamaños de palma.** Funcionan igual cerca o lejos de la cámara. El pellizco usa un umbral para cerrarse y otro para abrirse, y así no parpadea.
- **Los hechizos distinguen la intención.** Piden tiempo antes de activarse, toleran fallos breves del detector y cada mano sostiene solo uno. Es algo más lento, a cambio de que no salten sin querer.
- **La luz se calcula en la gráfica.** Cada hechizo es un *shader* que solo pinta su zona y se suma a la cámara oscurecida, sin librerías de gráficos.
- **El sonido se crea por código.** No hay archivos que descargar ni licencias que revisar, y puede seguir al gesto: el rayo sube de tono al separar las manos.
- **En Malabares, la física va aparte del dibujo.** El juego avisa de lo que pasa y otras piezas lo pintan y lo hacen sonar. Así un programa puede jugar partidas enteras en las pruebas.
- **La marioneta es una física propia y pequeña.** Trece puntos unidos por piezas rígidas y colgados de hilos, a 480 pasos fijos por segundo: se mueve igual en cualquier pantalla. El detector pierde las manos a ratos, así que cada muñeco espera a la suya antes de caerse.
- **La pintura es un fluido simulado en la gráfica.** En cada paso arrastra la velocidad y el color, refuerza los remolinos y resta la presión para que nada se comprima. La velocidad se calcula en una malla cuatro veces menor que la del color, porque el ojo sigue el color. Por debajo de cierta velocidad se detiene del todo: si no, el dibujo seguiría moviéndose y los colores acabarían sucios.
- **La calidad se adapta al equipo.** Si la pantalla baja de 45 imágenes por segundo, se dibuja a menos resolución y se detectan las manos con menos frecuencia. Si sobra fluidez, vuelve a subir, y si bajar no mejora nada, la recupera. Sin tarjeta gráfica, las manos se detectan con el procesador, que en ese caso es unas cuatro veces más rápido.
- **Los botones son HTML normal.** La mano acaba en un clic, por lo que ratón y teclado funcionan sin código aparte.

### Añadir un modo

1. Crea `src/modos/tu-modo/index.ts` y exporta `crear()`, que devuelve un `Modo` (`iniciar`, `actualizar`, `dibujar` y `destruir`).
2. Añádelo a `src/modos/catalogo.ts`. El menú lo mostrará solo.

Mientras esté a medias, añádelo solo si `import.meta.env.DEV` es cierto: aparecerá con `npm run dev`, pero no en la web publicada.

Idea para más adelante: una mascota virtual.

## Privacidad

El vídeo se procesa en tu equipo y no se envía a ningún sitio. MediaPipe sí envía a Google [métricas de rendimiento y uso](https://goo.gle/mediapipe-privacy), por lo que la web pide aceptarlo antes de cargarlo.

## Licencia

El código de Maniobra tiene [licencia MIT](LICENSE).

La detección usa [MediaPipe Tasks Vision](https://www.npmjs.com/package/@mediapipe/tasks-vision) y su modelo Hand Landmarker, ambos de Google y con licencia Apache 2.0. El modelo está incluido en `public/modelos/`, junto a [su licencia](public/modelos/LICENSE).
