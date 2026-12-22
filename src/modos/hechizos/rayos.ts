import type { Mano } from '../../base/manos';
import type { RayoVisible } from './luz';
import { medirPalma } from './palma';

/** Milisegundos con los dos pellizcos antes de que salte: evita chispazos al pasar. */
const ESPERA = 120;
const SALTAR = 220;
const APAGAR = 260;
/** Un fallo de detección más corto que esto no corta el rayo. */
const GRACIA = 200;
const RETRASO = 35;

type Extremo = { id: number; x: number; y: number };

/** Un solo rayo, entre los dedos de las dos manos mientras ambas pellizcan. */
export class Rayos {
  private extremos: [Extremo, Extremo] | undefined;
  private grosor = 0;
  private juntos = 0;
  private perdido = 0;
  private encendido = false;
  private fuerza = 0;

  /** Manos que no pueden hacer otro hechizo. */
  ocupada(id: number): boolean {
    return this.encendido && (this.extremos?.some((e) => e.id === id) ?? false);
  }

  /** `ocupada` dice si una mano ya sostiene otro hechizo. */
  actualizar(
    manos: readonly Mano[],
    aspecto: number,
    dt: number,
    ocupada: (id: number) => boolean = () => false,
  ): readonly RayoVisible[] {
    if (this.encendido) this.mantener(manos, aspecto, dt);
    else this.esperar(manos, aspecto, dt, ocupada);

    this.fuerza = this.encendido
      ? Math.min(1, this.fuerza + dt / SALTAR)
      : Math.max(0, this.fuerza - dt / APAGAR);
    if (!this.extremos || this.fuerza === 0) return [];
    const [a, b] = this.extremos;
    return [{ a, b, grosor: this.grosor, fuerza: this.fuerza, saltando: this.encendido }];
  }

  private esperar(
    manos: readonly Mano[],
    aspecto: number,
    dt: number,
    ocupada: (id: number) => boolean,
  ): void {
    // En un puño también se tocan pulgar e índice, pero eso es el gesto del fuego.
    const listas = manos.filter(
      (m) => m.pellizco && !ocupada(m.id) && !medirPalma(m, aspecto).puno,
    );
    const [una, otra] = listas;
    this.juntos = una && otra ? this.juntos + dt : 0;
    if (!una || !otra || this.juntos < ESPERA) return;
    this.extremos = [
      { id: una.id, ...entreDedos(una) },
      { id: otra.id, ...entreDedos(otra) },
    ];
    this.grosor = (medirPalma(una, aspecto).tamano + medirPalma(otra, aspecto).tamano) / 2;
    this.encendido = true;
    this.fuerza = 0;
    this.juntos = 0;
    this.perdido = 0;
  }

  private mantener(manos: readonly Mano[], aspecto: number, dt: number): void {
    const avance = 1 - Math.exp(-dt / RETRASO);
    let falta = false;
    let tamano = 0;
    for (const extremo of this.extremos!) {
      const mano = manos.find((m) => m.id === extremo.id);
      if (!mano) {
        falta = true;
        continue;
      }
      // Abrir los dedos es una orden y corta al momento; perder la mano puede ser un fallo.
      if (!mano.pellizco) this.encendido = false;
      const destino = entreDedos(mano);
      extremo.x += (destino.x - extremo.x) * avance;
      extremo.y += (destino.y - extremo.y) * avance;
      tamano += medirPalma(mano, aspecto).tamano / 2;
    }
    if (!falta) this.grosor += (tamano - this.grosor) * avance;
    this.perdido = falta ? this.perdido + dt : 0;
    if (this.perdido > GRACIA) this.encendido = false;
  }
}

function entreDedos({ puntos }: Mano): { x: number; y: number } {
  return { x: (puntos[4]!.x + puntos[8]!.x) / 2, y: (puntos[4]!.y + puntos[8]!.y) / 2 };
}
