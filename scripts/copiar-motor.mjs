// Copies the MediaPipe engine from node_modules to public/, so we serve it ourselves.
// Its version then always matches package.json, and there is no dependency on a CDN.
import { copyFile, mkdir } from 'node:fs/promises';

const origen = new URL('../node_modules/@mediapipe/tasks-vision/wasm/', import.meta.url);
const destino = new URL('../public/motor/', import.meta.url);

await mkdir(destino, { recursive: true });
for (const archivo of ['vision_wasm_internal.js', 'vision_wasm_internal.wasm']) {
  await copyFile(new URL(archivo, origen), new URL(archivo, destino));
}
// Its license requires shipping a copy of it.
for (const archivo of ['LICENSE', 'NOTICE']) {
  await copyFile(new URL(`../${archivo}`, origen), new URL(archivo, destino));
}
