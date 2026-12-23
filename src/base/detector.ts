import { FilesetResolver, HandLandmarker } from '@mediapipe/tasks-vision';
import { dibujaPorSoftware } from './grafica';

/** Coordinates from 0 to 1 relative to the image, not mirrored. */
export interface Punto {
  x: number;
  y: number;
}

/** A point of a hand. `z` is the depth on the scale of `x`: lower is closer to the camera. */
export interface PuntoMano extends Punto {
  z: number;
}

/** A hand exactly as the model returns it, with no memory of the previous image. */
export interface ManoDetectada {
  /** The 21 points of the hand, in MediaPipe order. */
  puntos: PuntoMano[];
  /** How sure the model is that it is the right hand: from -1 (left) to 1 (right). */
  derecha: number;
}

/**
 * The only thing the rest of the project knows about detection.
 * MediaPipe can be replaced, or moved to a worker, without touching the code that uses it.
 */
export interface Detector {
  readonly procesador: 'GPU' | 'CPU';
  detectar(video: HTMLVideoElement, ahora: number): ManoDetectada[];
}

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

  // Without a graphics card, emulating one is about four times slower than computing directly.
  let procesador: 'GPU' | 'CPU' = dibujaPorSoftware() ? 'CPU' : 'GPU';
  let modelo: HandLandmarker;
  try {
    modelo = await crear(procesador);
  } catch (error) {
    if (procesador === 'CPU') throw error;
    console.warn('La GPU no está disponible para la detección; se usa la CPU.', error);
    procesador = 'CPU';
    modelo = await crear('CPU');
  }

  return {
    procesador,
    detectar(video, ahora) {
      const { landmarks, handedness } = modelo.detectForVideo(video, ahora);
      return landmarks.map((puntos, i) => {
        const lado = handedness[i]?.[0];
        return { puntos, derecha: lado ? (lado.categoryName === 'Right' ? 1 : -1) * lado.score : 0 };
      });
    },
  };
}
