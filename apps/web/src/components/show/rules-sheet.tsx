'use client';
import { Dialog } from 'radix-ui';
import type { ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Sheet } from '@/components/ui/sheet';
import { BoutRulesBody } from './bout-rules';
import { fieldText, formatName } from '@/lib/format';
import { rulesOf, type RulesFacts } from '@/lib/rules';

/** "How this contest works": the rules, numbered, from the room. Opened from a pass, the desk, the console or a watch page. */
export function RulesSheet({
  facts,
  trigger,
  open,
  onOpenChange,
}: {
  facts: RulesFacts;
  trigger?: ReactNode;
  open?: boolean;
  onOpenChange?: (o: boolean) => void;
}) {
  const sections = rulesOf(facts);
  const fmt = facts.room.play === 'canvas' ? (facts.venue?.name ?? 'Venues') : formatName(facts.room.play);
  return (
    <Sheet
      {...(trigger ? { trigger } : {})}
      {...(open !== undefined ? { open } : {})}
      {...(onOpenChange ? { onOpenChange } : {})}
      wide
      kicker={`The rules · ${fmt} · ${fieldText(facts.room.size)}`}
      title="How this contest works"
      description={facts.room.name}
      footer={
        <Dialog.Close asChild>
          <Button variant="primary">Got it</Button>
        </Dialog.Close>
      }
    >
      <ol className="flex flex-col gap-6">
        {sections.map((s, i) => (
          <li key={s.title} className="flex gap-4">
            <span
              aria-hidden
              className="grid size-7 shrink-0 place-items-center rounded-full bg-ink-800 font-mono text-[13px] font-bold text-paper"
            >
              {i + 1}
            </span>
            <section className="flex flex-col gap-2">
              <h3 className="text-[17px] font-semibold text-paper">{s.title}</h3>
              <ul className="flex flex-col gap-1.5">
                {s.lines.map((l) => (
                  <li key={l} className="text-[15px] leading-relaxed text-ink-300">
                    {l}
                  </li>
                ))}
              </ul>
            </section>
          </li>
        ))}
      </ol>
      {/* a Callout bout: Edge, coins and season points in plain words (Paper rooms made as a bout) */}
      {facts.room.play === 'paper' && facts.bout && (
        <section className="mt-6 flex flex-col gap-3 border-t border-ink-700 pt-5">
          <h3 className="text-[15px] font-semibold text-paper">How bouts and Edge work</h3>
          <BoutRulesBody solo={facts.room.size === 1} />
        </section>
      )}
    </Sheet>
  );
}
