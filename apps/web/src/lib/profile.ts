// Small facts about profiles the pages share: where a social user name leads, and the address a profile is shared at.
import type { SocialLinks } from '@earnduel/contract';

export const NETWORK: Array<{ key: keyof SocialLinks; label: string; url: (name: string) => string }> = [
  { key: 'x', label: 'X', url: (n) => `https://x.com/${n}` },
  { key: 'instagram', label: 'Instagram', url: (n) => `https://instagram.com/${n}` },
  { key: 'tiktok', label: 'TikTok', url: (n) => `https://www.tiktok.com/@${n}` },
  { key: 'linkedin', label: 'LinkedIn', url: (n) => `https://www.linkedin.com/in/${n}` },
  { key: 'telegram', label: 'Telegram', url: (n) => `https://t.me/${n}` },
];

/** a profile's shared address: the page */
export const profileLink = (origin: string, handle: string) => `${origin}/u/${handle}`;
