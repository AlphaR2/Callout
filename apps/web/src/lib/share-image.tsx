// The preview image of a share link (1200×630), what X, WhatsApp and Telegram show for /t, /c and /b. Raw colours only
// (the image renderer cannot read CSS variables): the --ed-* token values, as in app/opengraph-image.tsx.
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ImageResponse } from 'next/og';
import { headline, loadShare, pctTxt, usd } from './share';

export const shareImageSize = { width: 1200, height: 630 };
const C = {
  ink950: '#0B0C0E',
  ink700: '#2F333B',
  ink300: '#A2A6B0',
  paper: '#F3F3EE',
  volt: '#D7F04A',
  up: '#3DDC84',
  dn: '#F0445A',
};

export async function shareImage(id: string) {
  const [s, display, body, mark] = await Promise.all([
    loadShare(id),
    readFile(join(process.cwd(), 'public/fonts/Unbounded-Bold.ttf')),
    readFile(join(process.cwd(), 'public/fonts/Geist-Regular.ttf')),
    readFile(join(process.cwd(), 'public/mark.svg'), 'base64'),
  ]);
  const c = s?.card;
  const big = !c
    ? 'Callout'
    : c.kind === 'trade'
      ? pctTxt(c.pct)
      : c.kind === 'call'
        ? `${c.side === 'long' ? 'Long' : 'Short'} ${c.sym}`
        : c.pnl != null
          ? usd(c.pnl)
          : 'Done';
  const tone = !c
    ? C.paper
    : c.kind === 'trade'
      ? c.pnl >= 0
        ? C.up
        : C.dn
      : c.kind === 'bout' && c.pnl != null
        ? c.pnl >= 0
          ? C.up
          : C.dn
        : C.volt;
  return new ImageResponse(
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        padding: 72,
        background: C.ink950,
        color: C.paper,
        fontFamily: 'Geist',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 18 }}>
        {/* eslint-disable-next-line @next/next/no-img-element -- the image renderer draws a plain img, not next/image */}
        <img src={`data:image/svg+xml;base64,${mark}`} width={52} height={52} alt="" />
        <span style={{ fontFamily: 'Unbounded', fontSize: 32 }}>Callout</span>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
        <span style={{ fontSize: 40, color: C.ink300 }}>{s ? headline(s) : 'Call it. Prove it.'}</span>
        <span style={{ fontFamily: 'Unbounded', fontSize: 120, lineHeight: 1, letterSpacing: -4, color: tone }}>
          {big}
        </span>
      </div>
      <div style={{ display: 'flex', fontSize: 26, color: C.ink300 }}>Paper money · live prices · not advice</div>
    </div>,
    {
      ...shareImageSize,
      fonts: [
        { name: 'Unbounded', data: display, style: 'normal', weight: 700 },
        { name: 'Geist', data: body, style: 'normal', weight: 400 },
      ],
    },
  );
}
