/**
 * The thread: everything Zuby and the app tell you, and everything you ask, in one list.
 * The Zuby panel renders it; the notifications sheet shows its `note` messages.
 * (Prototype: `THREAD`, `post`, `note`, `kSay` in core.js.)
 */
import type { ThreadAction, ThreadMessage, ThreadPost } from '../types/core';
import { emit } from './bus';
import { ST } from './state';
import { showing } from './ui';

/** Every message, oldest first. A message's `id` is its index here. */
export const THREAD: ThreadMessage[] = [];

/**
 * Add a message to the thread: stamps `id` and `t`, and emits `post` (payload: the message).
 * A message that is not from you, arriving while the Zuby panel is closed, also counts as unread
 * (`ST.unread++`, event `unread`). Returns the same object.
 */
export function post(m: ThreadPost): ThreadMessage {
  const msg = m as ThreadMessage;
  msg.id = THREAD.length;
  msg.t = Date.now();
  THREAD.push(msg);
  if (msg.who !== 'me' && !showing('agent')) { ST.unread++; emit('unread'); }
  emit('post', msg);
  return msg;
}

/** Post a notification from the app. `html` is an HTML string; `tone` colours the title (`up`, `dn`, `live` or ''). */
export const note = (title: string, html: string, tone?: string, actions?: ThreadAction[] | null): ThreadMessage =>
  post({ who: 'note', title, html, tone, actions });

/** Post a message from Zuby. `html` is an HTML string. */
export const kSay = (title: string, html: string, actions?: ThreadAction[] | null): ThreadMessage =>
  post({ who: 'k', title, html, actions });

/** Nothing to start: the thread has no loops and no seed. Present so core/start can treat every module alike. */
export function init(): void {}
