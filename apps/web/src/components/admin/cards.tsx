'use client';
// Cards: trading-pass pictures made from the real numbers, for social posts and press. Pick a card and a size; the picture, its
// caption and every figure on it come from the numbers as they are now. A card that needs a figure that is missing is refused,
// never filled in. Saving a card to post is written to the audit list; a preview is not.
import { Copy, Download } from 'lucide-react';
import { useState } from 'react';
import { CARD_KINDS, CARD_SIZES, type CardKind, type CardSize } from '@earnduel/contract';
import { Button } from '@/components/ui/button';
import { Card, Notice } from '@/components/ui/misc';
import { Segmented } from '@/components/ui/segmented';
import { toast } from '@/components/ui/toast';
import { messageOf } from '@/lib/api';
import { useAdminCardPreviewQuery, useAdminCardSaveMutation } from '@/store/api';
import { Loading, PageHead, Panel } from './admin-ui';
import { InfoTip } from './info';

const KIND: Record<CardKind, { label: string; says: string }> = {
  milestone: { label: 'Milestone', says: 'The count of traders, and how close we are to the next round number.' },
  week: {
    label: 'The week',
    says: 'Battles hosted in the last 7 days, with new traders, traders played and callouts.',
  },
  top: { label: 'Top trader', says: 'The most active trader this week (public profiles only), with battles and wins.' },
  press: {
    label: 'Press snapshot',
    says: 'Traders, 90-day growth, activity and retention, for the figures we really have.',
  },
};
const SIZE: Record<CardSize, string> = {
  post: 'Feed post · 1080×1350',
  story: 'Story · 1080×1920',
  landscape: 'Link preview · 1200×630',
};

export function CardsPage() {
  const [kind, setKind] = useState<CardKind>('milestone');
  const [size, setSize] = useState<CardSize>('post');
  const q = useAdminCardPreviewQuery({ kind, size });
  const [save, saving] = useAdminCardSaveMutation();
  const c = q.data;
  const download = () =>
    void save({ kind, size })
      .unwrap()
      .then((r) => {
        const a = document.createElement('a');
        a.href = `data:image/png;base64,${r.png}`;
        a.download = `earnduel-${r.serial}.png`;
        a.click();
        toast.ok('Card saved', 'It is in the audit list.');
      })
      .catch((e) => toast.error('Not saved', messageOf(e)));
  return (
    <>
      <PageHead page="cards" />
      <div className="flex flex-col gap-3">
        <Segmented<CardKind>
          label="Card"
          value={kind}
          onChange={setKind}
          options={CARD_KINDS.map((k) => ({ value: k, label: KIND[k].label, hint: KIND[k].says }))}
        />
        <Segmented<CardSize>
          label="Size"
          value={size}
          onChange={setSize}
          options={CARD_SIZES.map((s) => ({ value: s, label: SIZE[s] }))}
        />
        <p className="flex items-center gap-1 text-[14px] text-ink-300">
          {KIND[kind].says}
          <InfoTip term="card" />
        </p>
      </div>
      {q.isFetching && !c ? (
        <Loading rows={2} />
      ) : q.error ? (
        <Notice tone="warn" title="This card can’t be made yet">
          {messageOf(q.error)} Nothing is invented: the card appears here as soon as the figure exists.
        </Notice>
      ) : c ? (
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
          <Card className="grid place-items-center p-4">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={`data:image/png;base64,${c.png}`}
              alt={`Preview of the ${KIND[kind].label} card`}
              width={c.width}
              height={c.height}
              className="max-h-[70dvh] w-auto max-w-full rounded-xl"
            />
          </Card>
          <div className="flex flex-col gap-4">
            <Panel title="Caption">
              <textarea
                readOnly
                value={c.caption}
                rows={6}
                aria-label="Caption"
                className="w-full resize-y rounded-xl border border-ink-700 bg-ink-950 p-3 text-[14px] leading-relaxed"
              />
              <Button
                size="sm"
                onClick={() => void navigator.clipboard?.writeText(c.caption).then(() => toast.ok('Caption copied'))}
              >
                <Copy className="size-4" aria-hidden /> Copy caption
              </Button>
            </Panel>
            <Panel title="Figures on the card">
              <dl className="divide-y divide-ink-700">
                {c.facts.map((f) => (
                  <div key={f.label} className="flex justify-between gap-3 py-1.5 text-[14px]">
                    <dt className="text-ink-300">{f.label}</dt>
                    <dd className="font-mono tabular-nums">{f.value}</dd>
                  </div>
                ))}
              </dl>
              <p className="text-[12px] text-ink-500">
                Reference {c.serial}. Every figure above is drawn on the card; nothing else is.
              </p>
            </Panel>
            <Button variant="primary" loading={saving.isLoading} onClick={download}>
              <Download className="size-4" aria-hidden /> Download PNG
            </Button>
            <p className="text-[12px] text-ink-500">
              Downloading is written to the audit list. The QR and the caption’s link carry a tag so its visits are
              counted in Growth.
            </p>
          </div>
        </div>
      ) : null}
    </>
  );
}
