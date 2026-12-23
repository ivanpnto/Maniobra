/** Milliseconds of fist before the energy shows: a passing fist does nothing. */
const ESPERA = 600;
const CARGA = 900;
/** This share of the charge lights it; asking for all of it would punish opening early. */
const MINIMO = 0.8;
/** Opening the hand goes through intermediate poses; staying in them longer cancels the charge. */
const A_MEDIAS = 400;
const PRENDER = 450;
const CONSUMIR = 550;
/** Without a palm underneath it goes out quickly: floating alone, it would look like a sticker. */
const EXTINGUIR = 220;
/** How long it holds while the hand changes pose, in case it was only a tremor. */
const SIN_PALMA = 180;
/** A detection failure shorter than this changes nothing. */
const GRACIA = 200;

/** `palma`: open and able to hold the flame. `otro`: any other pose. */
export type Gesto = 'puno' | 'palma' | 'otro' | 'ausente';

/**
 * The life of a flame: the fist charges it, opening the hand lights it and another fist ends it.
 * It also goes out if the palm stops holding it.
 * After that the hand must open: otherwise the same fist would start charging another one.
 */
export class Llama {
  private estado: 'reposo' | 'cargando' | 'encendida' | 'consumida' = 'reposo';
  private enPuno = 0;
  private ausente = 0;
  private aMedias = 0;
  private energia = 0;
  private fuego = 0;
  private apagado = CONSUMIR;

  /** From 0 to 1: energy coming out of the fist. */
  get carga(): number {
    return this.energia;
  }

  /** From 0 to 1: size of the flame. */
  get fuerza(): number {
    return this.fuego;
  }

  /** The hand is busy with fire and cannot summon a shield. */
  get activa(): boolean {
    return this.estado !== 'reposo' || this.fuego > 0;
  }

  get encendida(): boolean {
    return this.estado === 'encendida';
  }

  get terminada(): boolean {
    return !this.activa && this.enPuno === 0 && this.energia === 0;
  }

  actualizar(gesto: Gesto, dt: number): void {
    this.ausente = gesto === 'ausente' ? this.ausente + dt : 0;
    this.aMedias = gesto === 'otro' ? this.aMedias + dt : 0;
    const perdida = this.ausente > GRACIA;

    switch (this.estado) {
      case 'reposo':
        // On failure it drains quickly, not at once: a detection failure does not force a restart.
        this.enPuno = Math.max(0, this.enPuno + (gesto === 'puno' ? dt : -dt * 3));
        if (this.enPuno > ESPERA) this.estado = 'cargando';
        break;
      case 'cargando':
        if (perdida || this.aMedias > A_MEDIAS) this.estado = 'reposo';
        else if (gesto === 'palma') {
          this.estado = this.energia >= MINIMO ? 'encendida' : 'reposo';
        }
        break;
      case 'encendida':
        if (gesto === 'puno') {
          this.estado = 'consumida';
          this.apagado = CONSUMIR;
        } else if (perdida || this.aMedias > SIN_PALMA) {
          this.estado = 'consumida';
          this.apagado = EXTINGUIR;
        }
        break;
      case 'consumida':
        if (perdida || gesto === 'palma' || this.aMedias > A_MEDIAS) this.estado = 'reposo';
        break;
    }
    if (this.estado !== 'reposo') this.enPuno = 0;

    // Only a closed fist charges: half open, the energy stays as it is.
    if (this.estado !== 'cargando' || gesto === 'puno') {
      this.energia = acercar(this.energia, this.estado === 'cargando', dt / CARGA, dt / 300);
    }
    this.fuego = acercar(this.fuego, this.estado === 'encendida', dt / PRENDER, dt / this.apagado);
  }
}

function acercar(valor: number, sube: boolean, subida: number, bajada: number): number {
  return sube ? Math.min(1, valor + subida) : Math.max(0, valor - bajada);
}
