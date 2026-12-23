/** Abre la cámara y espera a que el vídeo tenga imagen. */
export async function abrirCamara(video: HTMLVideoElement): Promise<void> {
  // Fuera de HTTPS o localhost el navegador ni siquiera define mediaDevices.
  if (!navigator.mediaDevices) {
    throw new Error('La cámara solo funciona desde HTTPS o localhost.');
  }
  // 720p basta: el modelo reduce la imagen y más resolución solo añade trabajo.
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

/** Avisa si la cámara deja de funcionar a medias: se ha desenchufado o el sistema la ha cortado. */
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
