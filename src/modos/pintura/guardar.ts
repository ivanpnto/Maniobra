/** Downloads the canvas as seen, mirrored. It must be called right after drawing it. */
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
    // The download starts after the click: releasing it now would cancel it in some browsers.
    setTimeout(() => URL.revokeObjectURL(enlace.href), 10_000);
  }, 'image/png');
}

/** With date and time: one drawing does not overwrite another, and they sort themselves. */
export function nombre(fecha: Date): string {
  const dos = (n: number) => String(n).padStart(2, '0');
  const dia = [fecha.getFullYear(), dos(fecha.getMonth() + 1), dos(fecha.getDate())].join('-');
  const hora = [fecha.getHours(), fecha.getMinutes(), fecha.getSeconds()].map(dos).join('.');
  return `Maniobra ${dia} ${hora}.png`;
}
