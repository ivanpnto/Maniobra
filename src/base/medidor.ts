export interface Resumen {
  /** Imágenes por segundo que se pintan en pantalla. */
  pantalla: number;
  /** Imágenes nuevas por segundo que entrega la cámara y se analizan. */
  camara: number;
  /** Milisegundos por detección: media y percentil 95. */
  deteccionMedia: number;
  deteccionP95: number;
  /** Hueco más largo entre dos imágenes en pantalla, en milisegundos. */
  peorPausa: number;
  /** Parte de las imágenes analizadas en la que se vio alguna mano, de 0 a 1. */
  conMano: number;
}

interface Deteccion {
  instante: number;
  duracion: number;
  manos: number;
}

/** Acumula tiempos. Con `ventana`, olvida lo anterior a esos milisegundos. */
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

/** N instantes delimitan N - 1 intervalos. */
function ritmo(instantes: number[]): number {
  if (instantes.length < 2) return 0;
  const duracion = instantes.at(-1)! - instantes[0]!;
  return duracion > 0 ? ((instantes.length - 1) * 1000) / duracion : 0;
}
