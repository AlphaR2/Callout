// The share image of earnduel.com (1200×630): what a link to the site shows on X, WhatsApp, Telegram, LinkedIn. Raw
// colours only because the image renderer cannot read CSS variables: these are the --ed-* token values.
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ImageResponse } from 'next/og';

export const alt = 'EarnDuel · Trade head-to-head. On air.';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

const C = {
  ink950: '#0B0C0E',
  ink700: '#2A2D33',
  ink300: '#A2A6B0',
  paper: '#F3F3EE',
  volt: '#D7F04A',
  signal: '#4FD6C8',
};

export default async function Image() {
  const [display, body, mark] = await Promise.all([
    readFile(join(process.cwd(), 'public/fonts/Unbounded-Bold.ttf')),
    readFile(join(process.cwd(), 'public/fonts/Geist-Regular.ttf')),
    readFile(join(process.cwd(), 'public/mark.svg'), 'base64'),
  ]);
  return new ImageResponse(
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        padding: 72,
        background: `radial-gradient(70% 70% at 50% -10%, rgba(215,240,74,0.16), transparent 60%), ${C.ink950}`,
        color: C.paper,
        fontFamily: 'Geist',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 18 }}>
        <img src={`data:image/svg+xml;base64,${mark}`} width={56} height={56} alt="" />
        <span style={{ fontFamily: 'Unbounded', fontSize: 34 }}>EarnDuel</span>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        <span style={{ fontFamily: 'Unbounded', fontSize: 84, lineHeight: 1, letterSpacing: -3 }}>Trade</span>
        <span style={{ fontFamily: 'Unbounded', fontSize: 84, lineHeight: 1, letterSpacing: -3 }}>head-to-head.</span>
        <span style={{ fontFamily: 'Unbounded', fontSize: 84, lineHeight: 1.05, letterSpacing: -3, color: C.volt }}>
          On air.
        </span>
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 16, fontSize: 28, color: C.ink300 }}>
        <span style={{ width: 14, height: 14, borderRadius: 7, background: '#F0445A' }} />
        Live trading contests · paper money on live markets
      </div>
    </div>,
    {
      ...size,
      fonts: [
        { name: 'Unbounded', data: display, style: 'normal', weight: 700 },
        { name: 'Geist', data: body, style: 'normal', weight: 400 },
      ],
    },
  );
}
