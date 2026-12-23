/** Do, re, mi, sol, la: cualquier combinación suena bien, se coja como se coja. */
const ESCALA = [0, 2, 4, 7, 9];
const VOLUMEN = 0.35;

/** Los sonidos del modo, creados al momento. Sin archivos: no hay descargas ni licencias. */
export class Sonido {
  private readonly audio = new AudioContext();
  private readonly salida = this.audio.createGain();
  private readonly ruido = this.crearRuido();

  constructor(silenciado: boolean) {
    // Con varias pelotas coinciden sonidos: el compresor evita que saturen.
    const compresor = this.audio.createDynamicsCompressor();
    this.salida.connect(compresor).connect(this.audio.destination);
    this.salida.gain.value = silenciado ? 0 : VOLUMEN;
  }

  silenciar(si: boolean): void {
    // Un corte en seco se oye como un chasquido.
    this.salida.gain.setTargetAtTime(si ? 0 : VOLUMEN, this.audio.currentTime, 0.02);
  }

  /**
   * Un «pop» que sube por la escala con la racha. `lado`, de -1 a 1: suena por donde se ha
   * cogido, así se sabe qué mano ha sido sin mirarla.
   */
  coger(racha: number, lado: number): void {
    const paso = racha % (ESCALA.length * 2);
    const semitonos = ESCALA[paso % ESCALA.length]! + 12 * Math.floor(paso / ESCALA.length);
    const nota = 330 * 2 ** (semitonos / 12);
    this.tono({ desde: nota * 0.6, hasta: nota, glisa: 0.04, dura: 0.2, volumen: 1.6, lado });
  }

  /** Un soplido suave: se oye en cada lanzamiento y no debe cansar. */
  lanzar(lado: number): void {
    const t = this.audio.currentTime;
    const fuente = this.audio.createBufferSource();
    fuente.buffer = this.ruido;
    const filtro = this.audio.createBiquadFilter();
    filtro.type = 'bandpass';
    filtro.Q.value = 3;
    filtro.frequency.setValueAtTime(500, t);
    filtro.frequency.exponentialRampToValueAtTime(2200, t + 0.2);
    fuente.connect(filtro).connect(this.envolver(t, 0.26, 2.4, lado));
    fuente.start(t);
    fuente.stop(t + 0.29);
  }

  caer(lado: number): void {
    this.tono({ desde: 190, hasta: 48, glisa: 0.2, dura: 0.36, volumen: 2, lado });
    const t = this.audio.currentTime;
    const fuente = this.audio.createBufferSource();
    fuente.buffer = this.ruido;
    const filtro = this.audio.createBiquadFilter();
    filtro.type = 'lowpass';
    filtro.frequency.value = 900;
    fuente.connect(filtro).connect(this.envolver(t, 0.14, 1.4, lado));
    fuente.start(t);
    fuente.stop(t + 0.2);
  }

  entrar(): void {
    this.melodia([523, 784], 0.1);
  }

  record(): void {
    this.melodia([523, 659, 784, 1047], 0.09);
  }

  destruir(): void {
    void this.audio.close();
  }

  private melodia(notas: number[], separacion: number): void {
    notas.forEach((nota, i) => {
      this.tono({
        desde: nota, hasta: nota, glisa: 0.01, dura: 0.24, volumen: 0.6, lado: 0,
        espera: i * separacion,
      });
    });
  }

  private tono(o: {
    desde: number; hasta: number; glisa: number; dura: number; volumen: number; lado: number;
    espera?: number;
  }): void {
    const t = this.audio.currentTime + (o.espera ?? 0);
    const oscilador = this.audio.createOscillator();
    oscilador.type = 'triangle';
    oscilador.frequency.setValueAtTime(o.desde, t);
    oscilador.frequency.exponentialRampToValueAtTime(o.hasta, t + o.glisa);
    oscilador.connect(this.envolver(t, o.dura, o.volumen, o.lado));
    oscilador.start(t);
    oscilador.stop(t + o.dura + 0.03);
  }

  /** Sube casi al instante y se apaga solo, colocado a un lado u otro. */
  private envolver(t: number, dura: number, volumen: number, lado: number): AudioNode {
    const forma = this.audio.createGain();
    forma.gain.setValueAtTime(0.0001, t);
    forma.gain.exponentialRampToValueAtTime(volumen, t + 0.008);
    forma.gain.exponentialRampToValueAtTime(0.0001, t + dura);
    const posicion = this.audio.createStereoPanner();
    posicion.pan.value = Math.max(-1, Math.min(1, lado)) * 0.7;
    forma.connect(posicion).connect(this.salida);
    return forma;
  }

  private crearRuido(): AudioBuffer {
    const buffer = this.audio.createBuffer(1, this.audio.sampleRate * 0.3, this.audio.sampleRate);
    const datos = buffer.getChannelData(0);
    for (let i = 0; i < datos.length; i++) datos[i] = Math.random() * 2 - 1;
    return buffer;
  }
}
