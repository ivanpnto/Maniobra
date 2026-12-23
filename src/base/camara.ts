/** Opens the camera and waits until the video has an image. */
export async function abrirCamara(video: HTMLVideoElement): Promise<void> {
  // Outside HTTPS or localhost, the browser does not even define mediaDevices.
  if (!navigator.mediaDevices) {
    throw new Error('La cámara solo funciona desde HTTPS o localhost.');
  }
  // 720p is enough: the model shrinks the image, and more resolution only adds work.
  video.srcObject = await navigator.mediaDevices.getUserMedia({
    audio: false,
    video: { width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } },
  });
  await video.play();
}

export function explicarFallo(error: unknown): string {
  const nombre = error instanceof Error ? error.name : '';
  switch (nombre) {
    case 'NotAllowedError':
      return 'El navegador no tiene permiso para usar la cámara. Actívalo en el icono junto a la dirección y vuelve a intentarlo.';
    case 'NotFoundError':
      return 'No se ha encontrado ninguna cámara.';
    case 'NotReadableError':
      return 'La cámara está ocupada. Cierra otras aplicaciones que la usen y vuelve a intentarlo.';
    default:
      return `No se ha podido empezar: ${error instanceof Error ? error.message : String(error)}`;
  }
}

/** Reports when the camera stops midway: it was unplugged or the system cut it off. */
export function alPerderCamara(video: HTMLVideoElement, avisar: () => void): void {
  if (!(video.srcObject instanceof MediaStream)) return;
  for (const pista of video.srcObject.getVideoTracks()) pista.addEventListener('ended', avisar);
}

export function cerrarCamara(video: HTMLVideoElement): void {
  if (video.srcObject instanceof MediaStream) {
    video.srcObject.getTracks().forEach((pista) => pista.stop());
  }
  video.srcObject = null;
}
