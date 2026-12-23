export interface Resumen {
  /** Frames per second painted on screen. */
  pantalla: number;
  /** New images per second delivered by the camera and analyzed. */
  camara: number;
  /** Milliseconds per detection: mean and 95th percentile. */
  deteccionMedia: number;
  deteccionP95: number;
  /** Longest gap between two frames on screen, in milliseconds. */
  peorPausa: number;
  /** Share of the analyzed images in which a hand was seen, from 0 to 1. */
  conMano: number;
}

interface Deteccion {
  instante: number;
  duracion: number;
  manos: number;
}

/** Accumulates times. With `ventana`, it forgets anything older than that many milliseconds. */
export class Medidor {
  private pintados: number[] = [];
  private detecciones: Deteccion[] = [];

  constructor(private readonly ventana = Infinity) {}

  pintado(instante: number): void {
    this.pintados.push(instante);
    const limite = instante - this.ventana;
    while (this.pintados[0]! < limite) this.pintados.shift();
    while (this.detecciones.length > 0 && this.detecciones[0]!.instante < limite) {
      this.detecciones.shift();
    }
  }

  deteccion(instante: number, duracion: number, manos: number): void {
    this.detecciones.push({ instante, duracion, manos });
  }

  resumen(): Resumen {
    const duraciones = this.detecciones.map((d) => d.duracion).sort((a, b) => a - b);
    const total = duraciones.length;
    let peorPausa = 0;
    for (let i = 1; i < this.pintados.length; i++) {
      peorPausa = Math.max(peorPausa, this.pintados[i]! - this.pintados[i - 1]!);
    }
    return {
      pantalla: ritmo(this.pintados),
      camara: ritmo(this.detecciones.map((d) => d.instante)),
      deteccionMedia: total ? duraciones.reduce((a, b) => a + b, 0) / total : 0,
      deteccionP95: total ? duraciones[Math.ceil(total * 0.95) - 1]! : 0,
      peorPausa,
      conMano: total ? this.detecciones.filter((d) => d.manos > 0).length / total : 0,
    };
  }
}

/** N instants delimit N - 1 intervals. */
function ritmo(instantes: number[]): number {
  if (instantes.length < 2) return 0;
  const duracion = instantes.at(-1)! - instantes[0]!;
  return duracion > 0 ? ((instantes.length - 1) * 1000) / duracion : 0;
}
