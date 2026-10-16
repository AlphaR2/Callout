// A sponsor logo chosen on this device, made ready to send: fitted inside 1200×480 (never cropped) and kept as PNG so its
// transparency survives. The server checks it again and fits it inside 600×240.
const MAX_PICKED_BYTES = 12_000_000;

export async function prepareLogo(file: File): Promise<{ type: 'image/png'; image: string }> {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) throw new Error('Use a PNG, JPEG or WebP logo.');
  if (file.size > MAX_PICKED_BYTES) throw new Error('That logo is too big (12 MB at most).');
  const bitmap = await createImageBitmap(file).catch(() => {
    throw new Error('That file is not a picture this browser can read.');
  });
  if (bitmap.width < 32 || bitmap.height < 32) throw new Error('The logo is too small (32 px at least).');
  const scale = Math.min(1, 1200 / bitmap.width, 480 / bitmap.height);
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('This browser cannot prepare the logo.');
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/png'));
  if (!blob) throw new Error('This browser cannot prepare the logo.');
  const image = await new Promise<string>((res, rej) => {
    const fr = new FileReader();
    fr.onload = () => res(String(fr.result).split(',')[1] ?? '');
    fr.onerror = () => rej(new Error('Could not read the logo.'));
    fr.readAsDataURL(blob);
  });
  return { type: 'image/png', image };
}
