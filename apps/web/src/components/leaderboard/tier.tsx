import type { Tier } from '@earnduel/contract';
import { Pill, type Tone } from '@/components/ui/misc';

const TIER: Record<Tier, { label: string; tone: Tone }> = {
  bronze: { label: 'Bronze', tone: 'amber' },
  silver: { label: 'Silver', tone: 'neutral' },
  gold: { label: 'Gold', tone: 'volt' },
  platinum: { label: 'Platinum', tone: 'signal' },
  diamond: { label: 'Diamond', tone: 'violet' },
  master: { label: 'Master', tone: 'long' },
};

/** a rating tier, as a small label (Bronze up to Master). Not shown for now: the engine still works the tier out, and putting
 *  the label back is this one line (docs/LATER.md, "Kept on purpose"). */
export const SHOW_TIERS = false;
export function TierPill({ tier }: { tier: Tier | null }) {
  if (!SHOW_TIERS || !tier) return null;
  return <Pill tone={TIER[tier].tone}>{TIER[tier].label}</Pill>;
}
