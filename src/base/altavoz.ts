import { guardar, leer } from './memoria';

const VOLUMEN = 0.35;

export interface Tono {
  /** Frecuencias en hercios, y segundos que tarda en ir de una a otra. */
  desde: number;
  hasta: number;
  glisa: number;
  dura: number;
  volumen: number;
  /** De -1, izquierda, a 1, derecha. */
  lado: number;
  forma?: OscillatorType;
  /** Segundos hasta que empieza. */
  espera?: number;
}

export interface Soplo extends Tono {
  filtro: BiquadFilterType;
  /** Cuánto se cierra el filtro alrededor de su frecuencia. */
  cierre?: number;
}

/** Un sonido que dura mientras algo siga en pantalla y cambia con ello. */
export interface Voz {
  ajustar(estado: { volumen: number; frecuencia: number; lado: number }): void;
  parar(): void;
}

/**
 * Sonidos creados al momento, sin archivos: no hay descargas ni licencias. Cada modo abre el suyo
 * al entrar y lo cierra al salir. El silencio es común a todos y se recuerda.
 */
export class Altavoz {
  private readonly audio = new AudioContext();
  private readonly salida = this.audio.createGain();
  private readonly ruido = this.crearRuido();
  private readonly control = new AbortController();
  private callado = leer('silencio') === 'si';

  constructor() {
    // Cuando coinciden varios sonidos, el compresor evita que saturen.
    const compresor = this.audio.createDynamicsCompressor();
    this.salida.connect(compresor).connect(this.audio.destination);
    this.salida.gain.value = this.callado ? 0 : VOLUMEN;
    // Con la pestaña oculta la web se detiene, y una voz sostenida se quedaría sonando.
    document.addEventListener(
      'visibilitychange',
      () => void (document.hidden ? this.audio.suspend() : this.audio.resume()),
      { signal: this.control.signal },
    );
  }

  get silenciado(): boolean {
    return this.callado;
  }

  set silenciado(si: boolean) {
    this.callado = si;
    guardar('silencio', si ? 'si' : 'no');
    // Un corte en seco se oye como un chasquido.
    this.salida.gain.setTargetAtTime(si ? 0 : VOLUMEN, this.audio.currentTime, 0.02);
  }

  tono(o: Tono): void {
    const t = this.audio.currentTime + (o.espera ?? 0);
    const oscilador = this.audio.createOscillator();
    oscilador.type = o.forma ?? 'triangle';
    deslizar(oscilador.frequency, o, t);
    oscilador.connect(this.envolver(t, o));
    oscilador.start(t);
    oscilador.stop(t + o.dura + 0.03);
  }

  /** Ruido filtrado: aire, golpes, fuego. */
  soplo(o: Soplo): void {
    const t = this.audio.currentTime + (o.espera ?? 0);
    const fuente = this.fuenteDeRuido();
    const filtro = this.audio.createBiquadFilter();
    filtro.type = o.filtro;
    filtro.Q.value = o.cierre ?? 1;
    deslizar(filtro.frequency, o, t);
    fuente.connect(filtro).connect(this.envolver(t, o));
    fuente.start(t, Math.random());
    fuente.stop(t + o.dura + 0.03);
  }

  /** Empieza callada. Con `ruido` la frecuencia mueve el filtro; si no, la nota. */
  voz(tipo: OscillatorType | 'ruido'): Voz {
    const { audio } = this;
    const volumen = audio.createGain();
    volumen.gain.value = 0;
    const posicion = audio.createStereoPanner();
    volumen.connect(posicion).connect(this.salida);
    let fuente: AudioScheduledSourceNode;
    let frecuencia: AudioParam;
    if (tipo === 'ruido') {
      fuente = this.fuenteDeRuido();
      const filtro = audio.createBiquadFilter();
      filtro.type = 'lowpass';
      frecuencia = filtro.frequency;
      fuente.connect(filtro).connect(volumen);
    } else {
      const oscilador = audio.createOscillator();
      oscilador.type = tipo;
      frecuencia = oscilador.frequency;
      fuente = oscilador;
      fuente.connect(volumen);
    }
    fuente.start();
    return {
      ajustar(estado) {
        const t = audio.currentTime;
        volumen.gain.setTargetAtTime(estado.volumen, t, 0.03);
        frecuencia.setTargetAtTime(estado.frecuencia, t, 0.03);
        posicion.pan.setTargetAtTime(limitar(estado.lado), t, 0.03);
      },
      parar() {
        volumen.gain.setTargetAtTime(0, audio.currentTime, 0.03);
        fuente.stop(audio.currentTime + 0.25);
      },
    };
  }

  destruir(): void {
    this.control.abort();
    void this.audio.close();
  }

  /** Sube casi al instante y se apaga solo, colocado a un lado u otro. */
  private envolver(t: number, { dura, volumen, lado }: Tono): AudioNode {
    const forma = this.audio.createGain();
    forma.gain.setValueAtTime(0.0001, t);
    forma.gain.exponentialRampToValueAtTime(volumen, t + 0.008);
    forma.gain.exponentialRampToValueAtTime(0.0001, t + dura);
    const posicion = this.audio.createStereoPanner();
    posicion.pan.value = limitar(lado);
    forma.connect(posicion).connect(this.salida);
    return forma;
  }

  private fuenteDeRuido(): AudioBufferSourceNode {
    const fuente = this.audio.createBufferSource();
    fuente.buffer = this.ruido;
    fuente.loop = true;
    return fuente;
  }

  /** Dos segundos: más corto, al repetirse se le notaría el ritmo. */
  private crearRuido(): AudioBuffer {
    const { sampleRate } = this.audio;
    const buffer = this.audio.createBuffer(1, sampleRate * 2, sampleRate);
    const datos = buffer.getChannelData(0);
    for (let i = 0; i < datos.length; i++) datos[i] = Math.random() * 2 - 1;
    return buffer;
  }
}

function deslizar(frecuencia: AudioParam, { desde, hasta, glisa }: Tono, t: number): void {
  frecuencia.setValueAtTime(desde, t);
  frecuencia.exponentialRampToValueAtTime(hasta, t + glisa);
}

/** Nunca del todo a un lado: con auriculares resulta molesto. */
function limitar(lado: number): number {
  return Math.max(-1, Math.min(1, lado)) * 0.7;
}
