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

/** a rating tier, as a small label (Bronze up to Master) */
export function TierPill({ tier }: { tier: Tier | null }) {
  if (!tier) return null;
  return <Pill tone={TIER[tier].tone}>{TIER[tier].label}</Pill>;
}
