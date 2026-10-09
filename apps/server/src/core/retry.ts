// Retrying calls to outside services, and giving up on ones that hang. Every provider call goes through one of these, so a
// blip (a dropped connection, a 503, a rate limit) is absorbed where it happens and a hung connection can never hold a
// request, a job or a live show's heartbeat for ever.

/** a failure worth asking again about: no answer, a timeout, a server error, a rate limit. A refusal (4xx) is not. */
export function isTransient(e: unknown): boolean {
  const x = e as {
    status?: unknown;
    statusCode?: unknown;
    code?: unknown;
    name?: unknown;
    message?: unknown;
    cause?: unknown;
  };
  const status = typeof x?.status === 'number' ? x.status : typeof x?.statusCode === 'number' ? x.statusCode : null;
  if (status != null) return status >= 500 || status === 429 || status === 408;
  const code = String(x?.code ?? '');
  /* LiveKit's server SDK reports Twirp codes by name; Node reports socket errors by errno */
  if (
    /^(unavailable|resource_exhausted|deadline_exceeded|internal|ECONN\w+|ETIMEDOUT|EAI_AGAIN|ENOTFOUND|EPIPE|UND_ERR_\w+)$/.test(
      code,
    )
  )
    return true;
  if (x?.name === 'TimeoutError' || x?.name === 'AbortError') return true;
  if (/fetch failed|socket hang up|timed out|timeout|network|ECONNRESET/i.test(String(x?.message ?? ''))) return true;
  return x?.cause ? isTransient(x.cause) : false;
}

export interface RetryOptions {
  /** attempts in all (default 3) */
  tries?: number;
  /** wait before the second attempt, doubled each time (default 500 ms) */
  baseMs?: number;
  /** which failures to ask again about (default: isTransient) */
  transient?: (e: unknown) => boolean;
  /** called before each wait, for a log line */
  onRetry?: (e: unknown, attempt: number) => void;
}

export async function withRetry<T>(fn: (attempt: number) => Promise<T>, o: RetryOptions = {}): Promise<T> {
  const tries = o.tries ?? 3;
  const transient = o.transient ?? isTransient;
  for (let attempt = 1; ; attempt++) {
    try {
      return await fn(attempt);
    } catch (e) {
      if (attempt >= tries || !transient(e)) throw e;
      o.onRetry?.(e, attempt);
      await new Promise((r) => setTimeout(r, (o.baseMs ?? 500) * 2 ** (attempt - 1)));
    }
  }
}

/** Give up on a promise after `ms` (the call itself may carry on in the background: SDK clients that cannot be given an
 *  abort signal are bounded this way). The error is transient, so a retry wrapper may try again. */
export function withTimeout<T>(p: Promise<T>, ms: number, what = 'the call'): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  const limit = new Promise<never>((_, reject) => {
    timer = setTimeout(
      () => reject(Object.assign(new Error(`${what} timed out after ${ms / 1000} s`), { name: 'TimeoutError' })),
      ms,
    );
    timer.unref();
  });
  return Promise.race([p, limit]).finally(() => clearTimeout(timer));
}
