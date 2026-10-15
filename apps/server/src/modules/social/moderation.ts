// The line of trash talk on a callout: short, and nothing that is advertising, a contact detail, markup or noise. Words an
// operator wants kept out are listed in ED_BLOCKED_WORDS (comma separated); reports reach the operator for the rest.
import { CALLOUT } from '@earnduel/contract';

const URL_LIKE = /(https?:\/\/|www\.|\b[a-z0-9-]+\.(com|net|org|io|xyz|ru|ly|gg|me|co|app|dev|ng|uk)\b)/i;
const EMAIL_LIKE = /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i;
const PHONE_LIKE = /(?:\+?\d[\s().-]*){8,}/;
const SHOUTING_RUN = /(.)\1{5,}/u;
const MARKUP = /[<>\u0000-\u001f\u007f]/;

export type Moderated = { ok: true; text: string } | { ok: false; why: string };

/** `blocked`: lower-case words and phrases from the operator's list */
export function moderate(raw: unknown, blocked: readonly string[] = []): Moderated {
  const text = String(raw ?? '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!text) return { ok: true, text: '' };
  if (text.length > CALLOUT.trashMax) return { ok: false, why: `keep it to ${CALLOUT.trashMax} characters` };
  if (MARKUP.test(text)) return { ok: false, why: 'no markup or control characters' };
  if (URL_LIKE.test(text) || EMAIL_LIKE.test(text)) return { ok: false, why: 'no links or email addresses' };
  if (PHONE_LIKE.test(text)) return { ok: false, why: 'no phone numbers' };
  if (SHOUTING_RUN.test(text)) return { ok: false, why: 'no long runs of the same character' };
  const low = text.toLowerCase();
  for (const w of blocked)
    if (
      w &&
      new RegExp(`(^|[^\\p{L}\\p{N}])${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|[^\\p{L}\\p{N}])`, 'u').test(low)
    )
      return { ok: false, why: 'that wording is not allowed here' };
  return { ok: true, text };
}

/** the operator's list from its setting */
export const blockedWords = (setting: string | undefined) =>
  (setting ?? '')
    .split(',')
    .map((w) => w.trim().toLowerCase())
    .filter(Boolean);
