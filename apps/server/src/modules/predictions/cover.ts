// A market's cover image: 1024×1024, in the pass's own kit (brand colours and fonts), made from the market's title. Panta
// wants a public image address for every market, so the picture is uploaded to the image host Panta signs for us
// (Cloudinary, through `markets/create/image-upload`) and the address that comes back is the market's `imageUrl`.
import { Resvg } from '@resvg/resvg-js';
import { FONTS, T, rect, tx } from '../mail/passcard';
import type { Panta } from './panta';

const S = 1024;

/** a title in lines of at most `n` characters, at most `max` lines */
function wrap(text: string, n: number, max: number): string[] {
  const out: string[] = [];
  let line = '';
  for (const w of text.split(/\s+/)) {
    if ((line + ' ' + w).trim().length > n && line) {
      out.push(line);
      line = w;
    } else line = (line + ' ' + w).trim();
  }
  if (line) out.push(line);
  if (out.length > max) {
    out.length = max;
    out[max - 1] = out[max - 1]!.replace(/.{0,2}$/, '…');
  }
  return out;
}

export function coverPNG(title: string, show: string, when: string): Buffer {
  const lines = wrap(title, 17, 4);
  let b =
    rect(0, 0, S, S, 0, T.i950) + rect(64, 64, S - 128, S - 128, 36, T.i900) + rect(64, 64, 14, S - 128, 7, T.volt);
  b += tx(120, 120, 'EarnDuel · prediction', 'LABEL', 26, T.volt);
  lines.forEach((l, i) => (b += tx(120, 250 + i * 118, l, 'DISPLAY', 88, T.paper)));
  b += tx(120, S - 250, show.length > 36 ? show.slice(0, 35) + '…' : show, 'NAME', 38, T.i300);
  b += tx(120, S - 190, when, 'LABEL', 28, T.i300);
  b += tx(120, S - 130, 'Paper-money trading contest', 'LABEL', 24, T.i500);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${S}" height="${S}" viewBox="0 0 ${S} ${S}">${b}</svg>`;
  return new Resvg(svg, {
    fitTo: { mode: 'width', value: S },
    font: { fontFiles: FONTS, loadSystemFonts: false, defaultFontFamily: 'Geist' },
    background: T.i950,
  })
    .render()
    .asPng();
}

/** Upload a picture to the host Panta signs for, and return its public address. */
export async function uploadCover(panta: Panta, png: Buffer, f: typeof fetch = globalThis.fetch): Promise<string> {
  const signed = await panta.imageUpload();
  const form = new FormData();
  for (const [k, v] of Object.entries(signed.fields)) form.append(k, String(v));
  form.append('file', new Blob([new Uint8Array(png)], { type: 'image/png' }), 'cover.png');
  const res = await f(signed.uploadUrl, { method: 'POST', body: form, signal: AbortSignal.timeout(30_000) });
  const j = (await res.json().catch(() => ({}))) as { secure_url?: string; error?: { message?: string } };
  if (!res.ok || !j.secure_url)
    throw new Error(`the image host refused the picture (${j.error?.message ?? res.status})`);
  return j.secure_url;
}
