// Cloudflare Stream: where viewers watch the broadcast. LiveKit Egress still composes the programme (the stage page, the
// cameras, the sound); it sends one more RTMP output, to a Stream "live input" made for the show, and Stream's network
// serves the picture to viewers (HLS, or low-latency HLS: a few seconds behind live instead of the 12-20 s of plain 4 s
// segments from the R2 bucket). The R2 HLS and the MP4 recording stay: the HLS is the viewers' fallback if Stream's picture
// does not arrive, the MP4 is the host's file.
//
// Costs (Cloudflare's pricing page, 9 Oct 2026; check it before relying on these): ingest and encoding are free;
// delivery is $1 per 1,000 minutes watched; stored minutes (the live recording Stream needs for low-latency HLS) are
// prepaid at $5 per month per 1,000 minutes, and are deleted after `deleteRecordingAfterDays` (30, the minimum).
//
// Set up: an API token with the Stream:Edit permission, the account id, and the account's customer code (the `customer-…`
// part of its playback addresses, in the dashboard under Stream). See docs/DEPLOY.md.
import { ApiError } from '../../core/errors';
import { withRetry } from '../../core/retry';

export interface StreamSettings {
  CF_STREAM_ACCOUNT_ID?: string | undefined;
  CF_STREAM_API_TOKEN?: string | undefined;
  /** "customer-abc123" or "abc123" */
  CF_STREAM_CUSTOMER_CODE?: string | undefined;
  /** low-latency HLS (needs the live recording on, so a stored-minutes cost); default on */
  CF_STREAM_LOW_LATENCY?: boolean | undefined;
  /** delete a show's live input when its broadcast stops (default off: see deleteInput) */
  CF_STREAM_DELETE_INPUT?: boolean | undefined;
  /** the Cloudflare account id the R2 bucket is in: the same account usually holds Stream */
  R2_ACCOUNT_ID?: string | undefined;
}

export interface LiveInput {
  uid: string;
  /** where Egress sends the programme: the RTMPS address with the stream key on the end */
  rtmp: string;
  /** what viewers play */
  hls: string;
}

const API = 'https://api.cloudflare.com/client/v4';

export function cloudflareStream(env: StreamSettings, fetchImpl: typeof fetch = globalThis.fetch) {
  const account = env.CF_STREAM_ACCOUNT_ID ?? env.R2_ACCOUNT_ID;
  const code = (env.CF_STREAM_CUSTOMER_CODE ?? '').replace(/^customer-/, '').replace(/\.cloudflarestream\.com.*$/, '');
  const ready = !!(account && env.CF_STREAM_API_TOKEN && code);
  const lowLatency = env.CF_STREAM_LOW_LATENCY !== false;
  const deleteAfter = env.CF_STREAM_DELETE_INPUT === true;

  async function api<T>(method: string, path: string, body?: object): Promise<T> {
    const r = await fetchImpl(`${API}/accounts/${account}/stream${path}`, {
      method,
      headers: { authorization: 'Bearer ' + env.CF_STREAM_API_TOKEN, 'content-type': 'application/json' },
      ...(body ? { body: JSON.stringify(body) } : {}),
      signal: AbortSignal.timeout(10_000),
    });
    const j = (await r.json().catch(() => null)) as {
      success?: boolean;
      result?: T;
      errors?: Array<{ message?: string }>;
    } | null;
    if (!r.ok || !j?.success)
      /* `status` makes a 5xx or 429 retryable (core/retry.ts) and a refusal not */
      throw new ApiError(r.status, 'stream_error', j?.errors?.[0]?.message ?? `Cloudflare Stream answered ${r.status}`);
    return j.result as T;
  }

  /** the playback address of a live input (what a viewer's player loads) */
  const playback = (uid: string) =>
    `https://customer-${code}.cloudflarestream.com/${uid}/manifest/video.m3u8${lowLatency ? '?protocol=llhls' : ''}`;

  return {
    ready,
    lowLatency,
    deleteAfter,
    playback,

    /** A live input for one show. The recording is on only when low-latency HLS needs it (Stream's rule), and goes after 30 days. */
    async createInput(roomId: string): Promise<LiveInput> {
      const r = await withRetry(
        () =>
          api<{ uid: string; rtmps?: { url?: string; streamKey?: string } }>('POST', '/live_inputs', {
            meta: { name: `earnduel ${roomId}` },
            recording: { mode: lowLatency ? 'automatic' : 'off' },
            preferLowLatency: lowLatency,
            ...(lowLatency ? { deleteRecordingAfterDays: 30 } : {}),
          }),
        { tries: 2, baseMs: 800 },
      );
      if (!r.rtmps?.url || !r.rtmps.streamKey)
        throw new ApiError(502, 'stream_error', 'Cloudflare Stream did not return an ingest address');
      return { uid: r.uid, rtmp: r.rtmps.url.replace(/\/?$/, '/') + r.rtmps.streamKey, hls: playback(r.uid) };
    },

    /** Delete a show's live input once its broadcast has stopped (each show makes one, and they pile up in the account).
     *  Cloudflare keeps a live recording as a video of its own, but whether deleting the input also removes it was not verified
     *  on 9 Oct 2026, so this is opt-in (CF_STREAM_DELETE_INPUT=1): check with a test show before turning it on. */
    async deleteInput(uid: string): Promise<void> {
      await withRetry(() => api<unknown>('DELETE', `/live_inputs/${encodeURIComponent(uid)}`), {
        tries: 2,
        baseMs: 800,
      });
    },

    /** a cheap read for the provider probes: the token and the account work */
    async check(): Promise<void> {
      await api('GET', '/live_inputs?per_page=1');
    },
  };
}
export type CloudflareStream = ReturnType<typeof cloudflareStream>;
