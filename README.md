# Maniobra

[![CI](https://github.com/ivanpnto/Maniobra/actions/workflows/ci.yml/badge.svg)](https://github.com/ivanpnto/Maniobra/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

**Spells, juggling, puppets, paint and camera filters controlled with your bare hands, in the browser.** A webcam tracks both hands, and after the first click the mouse is no longer needed.

**[Live demo](https://ivanpnto.github.io/Maniobra/)**: needs a computer, tablet or phone with a camera. The first visit downloads about 22 MB. The interface is in Spanish.

![One hand summons a shield while the other lights a flame and shoots at the shield, then both stretch a lightning bolt](docs/demo.webp)

<sub>The real app, with computer-generated hands and room instead of a camera.</sub>

## Modes

| Mode | What it does |
|---|---|
| **Hechizos** (spells) | Neon shield, flame, lightning and shots that bounce off the shield |
| **Malabares** (juggling) | Catch and throw up to three cartoon balls and beat your record |
| **Marioneta** (puppet) | A skeleton hangs from your fingers on a theater stage |
| **Pintura** (paint) | Thick paint that flows, swirls and mixes, simulated on the GPU |
| **Imagen** (image) | Brightness, saturation and filters, optionally inside a frame you open with your hands |

### Spells

| Spell | Gesture |
|---|---|
| **Shield** | Show your open palm and hold it still for one second. |
| **Fire** | Close your fist for a second and a half, then open it. Another fist puts it out, and so does turning the palm away from the camera or downwards. |
| **Lightning** | Pinch thumb and index finger with both hands, then pull them apart. |
| **Shot** | Point sideways with your index finger and your thumb up, then lower the thumb. With two fingers the shot is bigger and slower. It bounces off the edges and off the other hand's shield. |

| Shield and fire | Shot against the shield | Lightning |
|---|---|---|
| ![Blue shield on one hand and a flame on the other](docs/escudo-y-fuego.webp) | ![A green shot bounces off the shield](docs/disparo.webp) | ![A violet lightning bolt joins both hands](docs/rayo.webp) |

### Juggling

Pinch the ball to catch it, throw it upwards by opening your fingers, and catch it again. Every 10 catches in a row another ball comes in, up to three. The round ends when one falls. The record is kept in the browser.

| Three balls | New ball | Record |
|---|---|---|
| ![Three cartoon balls in the air](docs/malabares.webp) | ![A sign announces the second ball](docs/malabares-pelota.webp) | ![Confetti after beating the record](docs/malabares-record.webp) |

### Puppet

Raise an open hand and a skeleton hangs from your fingers. Two hands bring out two. Each finger plays a xylophone note, and the bones rattle when they hit the stage.

| Gesture | What it does |
|---|---|
| **Raise or lower the index or little finger** | Raises or lowers an arm. |
| **Bend the thumb or ring finger** | Lifts a knee. |
| **Close your fist** | Drops the puppet. Opening the hand picks it up again. |
| **Bring both puppets together with the index fingers raised** | They high-five. |

| Two-handed show | High five | Closed fist |
|---|---|---|
| ![Two skeletons hang from two hands on a stage with a red curtain](docs/marioneta.webp) | ![Both skeletons high-five](docs/marioneta-choque.webp) | ![A skeleton collapsed on the stage](docs/marioneta-caida.webp) |

### Paint

Each finger drops one color of thick paint. When you stop, the drawing stays still.

| Gesture | What it does |
|---|---|
| **Move your extended fingers** | Paints. With only the index finger, you draw a line. |
| **Move a fist** | Stirs the paint without adding more. |
| **Close both fists for one second** | Erases: the paint drips down. |
| **Hold a fist for one second over Guardar (save)** | Downloads the drawing at 1920×1080, without the camera image. |

| Painting | Erasing | Saved drawing |
|---|---|---|
| ![Two hands leave swirls of colored paint](docs/pintura.webp) | ![The paint drips under two fists](docs/pintura-borrar.webp) | ![Paint swirls on a light background](docs/pintura-guardada.webp) |

### Image

Two sliders change brightness and saturation, and there are comic, pixelated and simulated thermal filters. Pinch in the air with both hands and pull them apart to open a frame: the filter then applies only inside it.

| Menu | Comic frame | Thermal frame |
|---|---|---|
| ![Menu with the hands highlighted](docs/menu.webp) | ![Comic filter inside the frame](docs/imagen-comic.webp) | ![Thermal filter inside the frame](docs/imagen-termica.webp) |

## Controls

| Action | How |
|---|---|
| Select | Point with your index finger and pinch. |
| Leave a mode | Hold your index finger over **Salir** (exit) for one second, or press `Esc`. |
| Mute | Hold your index finger over **Silenciar** (mute). The choice is remembered. In the puppet mode, keep the other three fingers closed. |
| No hands | Menus and buttons also work with mouse and keyboard. |
| Diagnostics | Press `D` to see frame rate, detection time and quality level, or to record a 30-second measurement. |

## Tech stack

| Layer | Technologies |
|---|---|
| Language and build | TypeScript, Vite |
| Hand tracking | MediaPipe Hand Landmarker (21 points per hand) |
| Graphics | WebGL 2 with hand-written GLSL shaders, Canvas 2D |
| Sound | Web Audio, synthesized in code with no audio files |
| Testing & CI | Vitest, GitHub Actions, automatic deployment to GitHub Pages |

There are no graphics, physics or UI libraries: MediaPipe is the only runtime dependency.

## Architecture

```mermaid
flowchart LR
  camera[Camera] --> detector[MediaPipe<br>21 points per hand]
  detector --> tracking[Tracking<br>which hand is which]
  tracking --> hands[Hands<br>cursor and pinch]
  hands --> menu[Menu and buttons]
  hands --> mode[Open mode]
  camera --> mode
  mode --> screen[WebGL 2 or Canvas 2D]
```

- **Isolated modes:** a test fails if a mode imports code from another mode, the camera or MediaPipe. Modes can be added or removed without touching the rest.
- **One file knows MediaPipe:** only `detector.ts` depends on it, so it can be replaced or moved to a worker without changing its callers.
- **Hands with memory:** the detector can swap left and right during fast movements, so each hand is matched with its previous position and velocity.
- **Gestures measured in palm sizes:** they work the same near or far from the camera. Pinching uses one threshold to close and another to open, which avoids flickering.
- **Deliberate spells:** they need some time to trigger and tolerate brief detection failures. They are slightly slower in exchange for not firing by accident.
- **Rules apart from drawing:** the juggling game only reports what happens, and other pieces draw it and play it. A simulated player can therefore play whole rounds in the tests.
- **Small custom puppet physics:** thirteen points joined by rigid pieces and hung from strings, at a fixed 480 steps per second, so it moves the same on any screen.
- **Paint as a GPU fluid simulation:** each step carries velocity and color, reinforces swirls and subtracts pressure. Velocity uses a grid with four times fewer rows than color, because the eye follows the color.
- **Adaptive quality:** below 45 frames per second, the app draws at a lower resolution and detects hands less often. It goes back up when there is room to spare, and stops trying if lowering the quality does not help.
- **One interface for every screen:** plain CSS rearranges the same buttons by window size, so no mode has a separate mobile version.
- **Plain HTML buttons:** a hand gesture ends up as a click, so mouse and keyboard work without separate code.

## Performance

| Setup | Result |
|---|---|
| Windows, Edge, GTX 1660 SUPER | 60 frames per second, about 10 ms per detection |
| Browser without GPU acceleration | Choppy. The app shows a warning and detects hands on the CPU, about four times faster than emulating a GPU |

The layout adapts to desktop, vertical monitors, tablets and phones, upright or sideways. On phones and tablets, prop the device up so both hands are free. If it runs slowly, check that hardware acceleration is enabled in the browser.

## Getting started

**Prerequisites:** [Node.js](https://nodejs.org) 22.12 or newer, a webcam and a browser with WebGL 2.

```bash
git clone https://github.com/ivanpnto/Maniobra.git
cd Maniobra
npm install
npm run dev
```

Open the address shown in the terminal and accept the notice.

| Command | What it does |
|---|---|
| `npm run dev` | Starts the app locally |
| `npm test` | Runs the tests |
| `npm run build` | Checks the types and builds the app into `dist/` |

### Adding a mode

1. Create `src/modos/your-mode/index.ts` and export `crear()`, which returns a `Modo` (`iniciar`, `actualizar`, `dibujar` and `destruir`).
2. Add it to `src/modos/catalogo.ts`. The menu picks it up from there.

## Project structure

```
Maniobra/
├── src/
│   ├── base/            Camera, detection, tracking, gestures, sound and adaptive quality
│   ├── menu/            Main menu, built from the mode catalog
│   └── modos/           One folder per mode, all following the contract in base/modo.ts
├── tests/               Gestures, tracking, physics and isolation between modes
├── public/              Hand model and preview image
├── scripts/             Copies the MediaPipe engine before running or building
├── docs/                Images for this README
└── .github/workflows/   CI and deployment pipeline
```

## Privacy

Video is processed on your computer and is never sent anywhere. MediaPipe does send [performance and usage metrics](https://goo.gle/mediapipe-privacy) to Google, so the app asks for consent before loading it.

## Third-party code

[MediaPipe Tasks Vision](https://www.npmjs.com/package/@mediapipe/tasks-vision) and its Hand Landmarker model, by Google, under the Apache License 2.0. The model is included in `public/modelos/` along with [its license](public/modelos/LICENSE).

## How it was built

Built with an AI coding assistant; I designed the modes, gestures and visual style and tested everything.

## License

Released under the [MIT License](LICENSE).
