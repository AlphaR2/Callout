'use client';
import QRCode from 'qrcode';
import { useEffect, useState } from 'react';
import { cn } from '@/lib/cn';

/** A QR code of a link, drawn on paper so any phone camera reads it. */
export function Qr({
  value,
  size = 168,
  label,
  className,
}: {
  value: string;
  size?: number;
  label: string;
  className?: string;
}) {
  const [svg, setSvg] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    // the library needs literal colours: read them from the tokens rather than writing them here
    const css = getComputedStyle(document.documentElement);
    const dark = css.getPropertyValue('--ed-ink-950').trim(),
      light = css.getPropertyValue('--ed-paper').trim();
    QRCode.toString(value, { type: 'svg', errorCorrectionLevel: 'M', margin: 2, color: { dark, light } }).then(
      (s) => live && setSvg(s),
      () => live && setSvg(null),
    );
    return () => {
      live = false;
    };
  }, [value]);
  return (
    <div
      role="img"
      aria-label={label}
      style={{ width: size, height: size }}
      className={cn('overflow-hidden rounded-xl bg-paper [&>svg]:size-full', className)}
      // the SVG comes from the qrcode library, built from our own link: no user markup reaches it
      dangerouslySetInnerHTML={svg ? { __html: svg } : undefined}
    />
  );
}
