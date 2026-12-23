import { guardar, leer } from './memoria';

const VOLUMEN = 0.35;

export interface Tono {
  /** Frequencies in hertz, and the seconds it takes to go from one to the other. */
  desde: number;
  hasta: number;
  glisa: number;
  dura: number;
  volumen: number;
  /** From -1, left, to 1, right. */
  lado: number;
  forma?: OscillatorType;
  /** Seconds until it starts. */
  espera?: number;
}

export interface Soplo extends Tono {
  filtro: BiquadFilterType;
  /** How tightly the filter closes around its frequency. */
  cierre?: number;
}

/** A sound that lasts while something stays on screen and changes with it. */
export interface Voz {
  ajustar(estado: { volumen: number; frecuencia: number; lado: number }): void;
  parar(): void;
}

/**
 * Sounds created on the fly, without files: no downloads or licenses. Each mode opens its own
 * on entry and closes it on exit. Muting is shared by all of them and is remembered.
 */
export class Altavoz {
  private readonly audio = new AudioContext();
  private readonly salida = this.audio.createGain();
  private readonly ruido = this.crearRuido();
  private readonly control = new AbortController();
  private callado = leer('silencio') === 'si';

  constructor() {
    // When several sounds overlap, the compressor keeps them from clipping.
    const compresor = this.audio.createDynamicsCompressor();
    this.salida.connect(compresor).connect(this.audio.destination);
    this.salida.gain.value = this.callado ? 0 : VOLUMEN;
    // With the tab hidden the app stops, and a sustained voice would keep playing.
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
    // An abrupt cut is heard as a click.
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

  /** Filtered noise: air, hits, fire. */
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

  /** Starts silent. With `ruido`, the frequency moves the filter; otherwise, the note. */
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

  /** Rises almost instantly and fades on its own, placed to one side or the other. */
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

  /** Two seconds: any shorter and the loop would have an audible rhythm. */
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

/** Never fully to one side: it is unpleasant with headphones. */
function limitar(lado: number): number {
  return Math.max(-1, Math.min(1, lado)) * 0.7;
}
