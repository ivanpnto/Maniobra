/** Milisegundos de puño antes de que asome la energía: un puño de paso no hace nada. */
const ESPERA = 600;
const CARGA = 900;
/** Con esta parte de la carga ya prende; exigirla entera castigaría a quien abre pronto. */
const MINIMO = 0.8;
/** Abrir la mano pasa por posturas intermedias; quedarse más tiempo en ellas cancela la carga. */
const A_MEDIAS = 400;
const PRENDER = 450;
const CONSUMIR = 550;
/** Sin una palma debajo se apaga deprisa: flotando sola parecería una pegatina. */
const EXTINGUIR = 220;
/** Lo que aguanta mientras la mano cambia de postura, por si solo ha sido un temblor. */
const SIN_PALMA = 180;
/** Un fallo de detección más corto que esto no cambia nada. */
const GRACIA = 200;

/** `palma`: abierta y en posición de sostener la llama. `otro`: cualquier otra postura. */
export type Gesto = 'puno' | 'palma' | 'otro' | 'ausente';

/**
 * La vida de una llama: el puño la carga, al abrir la mano prende y otro puño la consume.
 * También se apaga si la palma deja de sostenerla.
 * Tras consumirse hay que abrir la mano: si no, el mismo puño empezaría a cargar otra.
 */
export class Llama {
  private estado: 'reposo' | 'cargando' | 'encendida' | 'consumida' = 'reposo';
  private enPuno = 0;
  private ausente = 0;
  private aMedias = 0;
  private energia = 0;
  private fuego = 0;
  private apagado = CONSUMIR;

  /** De 0 a 1: energía que sale del puño. */
  get carga(): number {
    return this.energia;
  }

  /** De 0 a 1: tamaño de la llama. */
  get fuerza(): number {
    return this.fuego;
  }

  /** La mano está ocupada con fuego y no puede invocar un escudo. */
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
        // Al fallar se vacía deprisa, no de golpe: un fallo de detección no obliga a repetir.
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

    // Solo carga el puño cerrado: a medio abrir, la energía se queda como está.
    if (this.estado !== 'cargando' || gesto === 'puno') {
      this.energia = acercar(this.energia, this.estado === 'cargando', dt / CARGA, dt / 300);
    }
    this.fuego = acercar(this.fuego, this.estado === 'encendida', dt / PRENDER, dt / this.apagado);
  }
}

function acercar(valor: number, sube: boolean, subida: number, bajada: number): number {
  return sube ? Math.min(1, valor + subida) : Math.max(0, valor - bajada);
}
