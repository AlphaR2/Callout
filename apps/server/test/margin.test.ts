import { describe, expect, it } from 'vitest';
import { marginOf } from '../src/modules/social/callouts';

const f = (user: string, net: number, finish: number, dq = false) => ({ user, net, finish, dq });

describe('a callout result margin', () => {
  it('is the winner over the other player', () => {
    expect(marginOf([f('a', 120, 1), f('b', 20, 2)])).toBe(100);
  });
  it('still counts an opponent who was marked out, when the winner made more', () => {
    expect(marginOf([f('a', 50, 1), f('b', 10, 2, true)])).toBe(40);
  });
  it('shows no figure when the marked-out opponent made more than the winner', () => {
    expect(marginOf([f('a', 10, 1), f('b', 50, 2, true)])).toBeNull();
  });
  it('has none with one player', () => {
    expect(marginOf([f('a', 10, 1)])).toBeNull();
  });
});
