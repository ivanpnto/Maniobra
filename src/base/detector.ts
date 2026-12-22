import { FilesetResolver, HandLandmarker } from '@mediapipe/tasks-vision';

/** Coordenadas de 0 a 1 respecto a la imagen, sin espejo. */
export interface Punto {
  x: number;
  y: number;
  z: number;
}

export interface Mano {
  /** Los 21 puntos de la mano, en el orden de MediaPipe. */
  puntos: Punto[];
}

/**
 * Lo único que el resto del proyecto conoce de la detección.
 * MediaPipe puede cambiarse, o moverse a un worker, sin tocar a quien lo usa.
 */
export interface Detector {
  readonly procesador: 'GPU' | 'CPU';
  detectar(video: HTMLVideoElement, ahora: number): Mano[];
}

export const CONEXIONES = HandLandmarker.HAND_CONNECTIONS;

export async function crearDetector(): Promise<Detector> {
  const motor = await FilesetResolver.forVisionTasks(new URL('motor', document.baseURI).href);
  const crear = (procesador: 'GPU' | 'CPU') =>
    HandLandmarker.createFromOptions(motor, {
      baseOptions: {
        modelAssetPath: new URL('modelos/hand_landmarker.task', document.baseURI).href,
        delegate: procesador,
      },
      runningMode: 'VIDEO',
      numHands: 2,
    });

  let procesador: 'GPU' | 'CPU' = 'GPU';
  let modelo: HandLandmarker;
  try {
    modelo = await crear('GPU');
  } catch (error) {
    console.warn('La GPU no está disponible para la detección; se usa la CPU.', error);
    procesador = 'CPU';
    modelo = await crear('CPU');
  }

  return {
    procesador,
    detectar: (video, ahora) =>
      modelo.detectForVideo(video, ahora).landmarks.map((puntos) => ({ puntos })),
  };
}
