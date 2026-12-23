import type { Mano } from '../../base/manos';
import type { RayoVisible } from './luz';
import { medirPalma } from './palma';

/** Milliseconds with both pinches before it strikes: avoids sparks in passing. */
const ESPERA = 120;
const SALTAR = 220;
const APAGAR = 260;
/** A detection failure shorter than this does not cut the lightning. */
const GRACIA = 200;
const RETRASO = 35;

type Extremo = { id: number; x: number; y: number };

/** A single bolt, between the fingers of both hands while they pinch. */
export class Rayos {
  private extremos: [Extremo, Extremo] | undefined;
  private grosor = 0;
  private juntos = 0;
  private perdido = 0;
  private encendido = false;
  private fuerza = 0;

  /** Hands that cannot cast another spell. */
  ocupada(id: number): boolean {
    return this.encendido && (this.extremos?.some((e) => e.id === id) ?? false);
  }

  /** `ocupada` tells whether a hand is already holding another spell. */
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
    // In a fist, thumb and index also touch, but that is the fire gesture.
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
      // Opening the fingers is an order and cuts at once; losing the hand may be a failure.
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
