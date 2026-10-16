// Sponsor logos: a host uploads one before (or while) setting the sponsor, and the room keeps its address. The server checks
// it is a picture, fits it inside 600×240 keeping its proportions and its transparency, and keeps it as PNG. Only an
// address this server made is accepted as a room's logo (`isOurLogo`): a room never points the broadcast at another site.
import { eq } from 'drizzle-orm';
import sharp from 'sharp';
import type { Db } from '../../db/client';
import { logos } from '../../db/schema';
import { newId } from '../../core/crypto';
import { fail } from '../../core/errors';

const MAX_PIXELS = 40_000_000;
const BOX = { w: 600, h: 240 };

export interface LogosDeps {
  db: Db;
  clock: () => number;
  /** this server's public address (the logo's address is built on it) */
  base: string;
}

export function createLogoService(d: LogosDeps) {
  const base = d.base.replace(/\/$/, '');
  const ours = new RegExp('^' + base.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '/v1/logos/lg_[0-9a-z]{10,32}$');
  /* uploads per person per hour, counted in this process */
  const spent = new Map<string, number[]>();

  return {
    /** an address this server made for a logo */
    isOurLogo: (url: string) => ours.test(url),

    async upload(owner: string, base64: string): Promise<string> {
      const now = d.clock();
      const recent = (spent.get(owner) ?? []).filter((t) => t > now - 3600_000);
      if (recent.length >= 20) fail(429, 'slow_down', 'too many logos this hour; try again later');
      recent.push(now);
      spent.set(owner, recent);

      const raw = Buffer.from(base64, 'base64');
      if (raw.length < 64 || raw.length > 2_000_000) fail(400, 'bad_image', 'the logo is too big (2 MB at most)');
      let out: Buffer;
      try {
        const img = sharp(raw, { limitInputPixels: MAX_PIXELS, failOn: 'error' });
        const meta = await img.metadata();
        if (!['jpeg', 'png', 'webp'].includes(meta.format ?? ''))
          fail(400, 'bad_image', 'use a PNG, JPEG or WebP logo');
        if ((meta.width ?? 0) < 32 || (meta.height ?? 0) < 32)
          fail(400, 'bad_image', 'the logo is too small (32 px at least)');
        out = await img
          .rotate()
          .resize(BOX.w, BOX.h, { fit: 'inside', withoutEnlargement: true })
          .png({ compressionLevel: 9 })
          .toBuffer();
      } catch (e) {
        if ((e as { status?: number }).status) throw e;
        fail(400, 'bad_image', 'that file is not a picture we can read');
      }
      const id = newId('lg', 16);
      await d.db.insert(logos).values({ id, owner, data: out!, type: 'image/png', createdAt: now });
      return `${base}/v1/logos/${id}`;
    },

    async get(id: string) {
      const [l] = await d.db.select().from(logos).where(eq(logos.id, id));
      return l ?? null;
    },
  };
}
export type LogoService = ReturnType<typeof createLogoService>;
