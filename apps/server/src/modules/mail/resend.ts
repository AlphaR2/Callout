// Sending email through Resend's HTTP API. Three modes, said plainly on every pass:
//   resend  RESEND_API_KEY is set: the email is really sent
//   outbox  local runs (ED_MAIL_OUTBOX=1): kept in memory and listed at GET /dev/outbox, nothing leaves the machine
//   off     no provider: the pass says email is not set up
// Until a sending domain is verified in Resend, its test sender (onboarding@resend.dev) delivers only to the account owner.
const API = 'https://api.resend.com/emails';
export const EMAIL_RE = /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]{2,}$/;

export interface Email {
  to: string;
  subject: string;
  html: string;
  text: string;
  attachments?: Array<{ filename: string; content: string; content_id?: string }>;
  /** the same key sends the same email once (Resend remembers it for 24 hours): a job that asks again after a timeout
   *  cannot deliver the pass twice */
  idempotencyKey?: string;
}
export interface OutboxEntry extends Email {
  id: string;
  at: number;
  from: string;
}
export type SendResult =
  | { status: 'sent'; id: string | null }
  | { status: 'outbox'; id: string }
  | { status: 'not_configured'; why: string }
  /** `retryable`: the failure was the network or the service (a timeout, a 5xx, a rate limit), not the message: asking again may work */
  | { status: 'failed'; why: string; retryable?: boolean };

export interface MailSettings {
  RESEND_API_KEY?: string | undefined;
  ED_MAIL_FROM?: string | undefined;
  ED_MAIL_OUTBOX?: boolean | undefined;
}

export function mailService(env: MailSettings, fetchImpl: typeof fetch = globalThis.fetch) {
  const raw = (env.ED_MAIL_FROM ?? '').trim();
  const from = raw ? (raw.includes('<') ? raw : 'EarnDuel <' + raw + '>') : 'EarnDuel <onboarding@resend.dev>';
  const key = env.RESEND_API_KEY;
  const mode: 'resend' | 'outbox' | 'off' = key ? 'resend' : env.ED_MAIL_OUTBOX ? 'outbox' : 'off';
  const outbox: OutboxEntry[] = [];

  async function send(m: Email): Promise<SendResult> {
    if (!EMAIL_RE.test(m.to)) return { status: 'failed', why: 'not an email address' };
    if (mode === 'off') return { status: 'not_configured', why: 'email is not set up on this server' };
    if (mode === 'outbox') {
      const id = 'outbox_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
      outbox.unshift({ id, at: Date.now(), from, ...m });
      if (outbox.length > 50) outbox.length = 50;
      return { status: 'outbox', id };
    }
    const ctl = new AbortController(),
      t = setTimeout(() => ctl.abort(), 8000);
    try {
      const r = await fetchImpl(API, {
        method: 'POST',
        signal: ctl.signal,
        headers: {
          authorization: 'Bearer ' + key,
          'content-type': 'application/json',
          ...(m.idempotencyKey ? { 'idempotency-key': m.idempotencyKey } : {}),
        },
        body: JSON.stringify({
          from,
          to: [m.to],
          subject: m.subject,
          html: m.html,
          text: m.text,
          ...(m.attachments?.length ? { attachments: m.attachments } : {}),
        }),
      });
      let j: { id?: string; message?: string; name?: string } = {};
      try {
        j = (await r.json()) as typeof j;
      } catch {
        /* no body */
      }
      if (!r.ok && /resend\.dev>$/.test(from) && /own email address|verify a domain/i.test(String(j.message)))
        return {
          status: 'failed',
          why: 'the sender is Resend’s test address: set ED_MAIL_FROM to an address on your verified domain',
        };
      if (!r.ok)
        return {
          status: 'failed',
          why: String(j.message ?? j.name ?? 'the email service answered ' + r.status).slice(0, 160),
          retryable: r.status >= 500 || r.status === 429 || r.status === 408,
        };
      return { status: 'sent', id: j.id ?? null };
    } catch (e) {
      return {
        status: 'failed',
        why:
          (e as Error)?.name === 'AbortError'
            ? 'the email service did not answer in time'
            : 'the email service could not be reached',
        retryable: true,
      };
    } finally {
      clearTimeout(t);
    }
  }
  return { mode, from, send, outbox };
}
export type MailService = ReturnType<typeof mailService>;
