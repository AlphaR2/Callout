// Where a profile's social user names lead, and the address a profile is shared at.
import { describe, expect, test } from 'vitest';
import { NETWORK, profileLink } from '../src/lib/profile';

describe('profile links', () => {
  test('a user name leads to its network, never an address the person typed', () => {
    const url = (k: string) => NETWORK.find((n) => n.key === k)!.url('ada_k');
    expect(url('x')).toBe('https://x.com/ada_k');
    expect(url('instagram')).toBe('https://instagram.com/ada_k');
    expect(url('tiktok')).toBe('https://www.tiktok.com/@ada_k');
    expect(url('linkedin')).toBe('https://www.linkedin.com/in/ada_k');
    expect(url('telegram')).toBe('https://t.me/ada_k');
    expect(NETWORK.map((n) => n.key)).toEqual(['x', 'instagram', 'tiktok', 'linkedin', 'telegram']);
  });

  test('a shared profile carries the sharer as its referral code', () => {
    expect(profileLink('https://www.earnduel.com', 'ada')).toBe('https://www.earnduel.com/u/ada');
    expect(profileLink('https://www.earnduel.com', 'ada', 'bola')).toBe('https://www.earnduel.com/u/ada?ref=bola');
  });
});
