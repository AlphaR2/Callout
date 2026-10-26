import { expect, test } from 'vitest';
import { ADMIN_ACTIONS, adminBroadcastRow, roomState } from '@earnduel/contract';
import {
  AUDIT,
  GLOSSARY,
  PAGES,
  PAGE_IDS,
  ROLE_MATRIX,
  RUNBOOKS,
  sentence,
} from '../src/components/admin/help-content';

test('every room state and broadcast state is explained', () => {
  for (const s of roomState.options) expect(GLOSSARY, `state.${s}`).toHaveProperty(`state.${s}`);
  for (const s of adminBroadcastRow.shape.state.options) expect(GLOSSARY, `bc.${s}`).toHaveProperty(`bc.${s}`);
});

test('every audit action the server can write is explained, and reads as a sentence', () => {
  for (const a of ADMIN_ACTIONS) {
    const e = AUDIT[a];
    expect(e.label.length, a).toBeGreaterThan(3);
    expect(e.means.length, a).toBeGreaterThan(15);
    const row = {
      at: 1,
      actor: 'ops@example.com',
      action: a,
      target: '@ada',
      detail: { why: 'a reason', note: 'a note', minutes: 30, role: 'admin', badge: 'verified' },
    };
    const s = sentence(row);
    expect(s.length, a).toBeGreaterThan(5);
    expect(s, a).not.toContain('undefined');
  }
  /* an action from a newer server still reads as something */
  expect(sentence({ at: 1, actor: 'x', action: 'future.thing', target: 't', detail: {} })).toContain('future.thing');
});

test('every page has a summary and points; the glossary entries are written out; runbooks have steps', () => {
  for (const p of PAGE_IDS) {
    expect(PAGES[p].summary.length, p).toBeGreaterThan(10);
    expect(PAGES[p].points.length, p).toBeGreaterThan(0);
  }
  for (const [k, v] of Object.entries(GLOSSARY)) {
    expect(v.title.length, k).toBeGreaterThan(1);
    expect(v.body.length, k).toBeGreaterThan(20);
  }
  expect(new Set(RUNBOOKS.map((r) => r.id)).size).toBe(RUNBOOKS.length);
  for (const r of RUNBOOKS) expect(r.steps.length, r.id).toBeGreaterThanOrEqual(2);
});

test('the role matrix agrees with the rules: an analyst never changes anything; only a super uses the emergency controls', () => {
  for (const r of ROLE_MATRIX) {
    if (!/^See |^Make and download/.test(r.what)) expect(r.analyst, r.what).toBe(false);
    if (/emergency|admins/i.test(r.what)) expect(r.admin, r.what).toBe(false);
    expect(r.super, r.what).toBe(true);
  }
});
