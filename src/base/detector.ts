import { FilesetResolver, HandLandmarker } from '@mediapipe/tasks-vision';
import { dibujaPorSoftware } from './grafica';

/** Coordenadas de 0 a 1 respecto a la imagen, sin espejo. */
export interface Punto {
  x: number;
  y: number;
}

/** Punto de una mano. `z` es la profundidad en la escala de `x`: menor, más cerca de la cámara. */
export interface PuntoMano extends Punto {
  z: number;
}

/** Una mano tal como sale del modelo, sin memoria de la imagen anterior. */
export interface ManoDetectada {
  /** Los 21 puntos de la mano, en el orden de MediaPipe. */
  puntos: PuntoMano[];
  /** Cuánto cree el modelo que es la derecha: de -1 (izquierda) a 1 (derecha). */
  derecha: number;
}

/**
 * Lo único que el resto del proyecto conoce de la detección.
 * MediaPipe puede cambiarse, o moverse a un worker, sin tocar a quien lo usa.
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

  // Sin tarjeta gráfica, imitar una es unas cuatro veces más lento que calcular directamente.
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
