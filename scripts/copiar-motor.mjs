// Copia el motor de MediaPipe desde node_modules a public/, para servirlo nosotros.
// Así su versión coincide siempre con la de package.json y no se depende de un CDN.
import { copyFile, mkdir } from 'node:fs/promises';

const origen = new URL('../node_modules/@mediapipe/tasks-vision/wasm/', import.meta.url);
const destino = new URL('../public/motor/', import.meta.url);

await mkdir(destino, { recursive: true });
for (const archivo of ['vision_wasm_internal.js', 'vision_wasm_internal.wasm']) {
  await copyFile(new URL(archivo, origen), new URL(archivo, destino));
}
// Su licencia obliga a acompañarlo de una copia.
for (const archivo of ['LICENSE', 'NOTICE']) {
  await copyFile(new URL(`../${archivo}`, origen), new URL(archivo, destino));
}
