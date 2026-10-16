// A picture chosen on this device, made ready to send: cropped square from the middle and shrunk to 512 px as JPEG, so
// a phone photo of several megabytes becomes a few hundred kilobytes. The server checks it again and shrinks it to 256.
export const MAX_PICKED_BYTES = 12_000_000;

export async function shrinkPicture(file: File): Promise<{ type: 'image/jpeg'; image: string }> {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) throw new Error('Use a JPEG, PNG or WebP picture.');
  if (file.size > MAX_PICKED_BYTES) throw new Error('That picture is too big (12 MB at most).');
  const bitmap = await createImageBitmap(file).catch(() => {
    throw new Error('That file is not a picture this browser can read.');
  });
  const side = Math.min(bitmap.width, bitmap.height);
  if (side < 64) throw new Error('The picture is too small (64 px at least).');
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = Math.min(512, side);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('This browser cannot prepare the picture.');
  ctx.drawImage(
    bitmap,
    (bitmap.width - side) / 2,
    (bitmap.height - side) / 2,
    side,
    side,
    0,
    0,
    canvas.width,
    canvas.height,
  );
  bitmap.close();
  const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/jpeg', 0.85));
  if (!blob) throw new Error('This browser cannot prepare the picture.');
  const image = await new Promise<string>((res, rej) => {
    const fr = new FileReader();
    fr.onload = () => res(String(fr.result).split(',')[1] ?? '');
    fr.onerror = () => rej(new Error('Could not read the picture.'));
    fr.readAsDataURL(blob);
  });
  return { type: 'image/jpeg', image };
}
