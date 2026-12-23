/** Descarga el lienzo tal como se ve, en espejo. Hay que llamarla justo después de dibujarlo. */
export function descargar(lienzo: HTMLCanvasElement): void {
  const copia = document.createElement('canvas');
  copia.width = lienzo.width;
  copia.height = lienzo.height;
  const ctx = copia.getContext('2d')!;
  ctx.scale(-1, 1);
  ctx.drawImage(lienzo, -copia.width, 0);
  copia.toBlob((imagen) => {
    if (!imagen) return;
    const enlace = document.createElement('a');
    enlace.href = URL.createObjectURL(imagen);
    enlace.download = nombre(new Date());
    enlace.click();
    // La descarga empieza después del clic: soltarla ya la cancelaría en algunos navegadores.
    setTimeout(() => URL.revokeObjectURL(enlace.href), 10_000);
  }, 'image/png');
}

/** Con fecha y hora: así un dibujo no pisa a otro y se ordenan solos. */
export function nombre(fecha: Date): string {
  const dos = (n: number) => String(n).padStart(2, '0');
  const dia = [fecha.getFullYear(), dos(fecha.getMonth() + 1), dos(fecha.getDate())].join('-');
  const hora = [fecha.getHours(), fecha.getMinutes(), fecha.getSeconds()].map(dos).join('.');
  return `Maniobra ${dia} ${hora}.png`;
}
