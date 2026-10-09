// A short memory of what went wrong lately, for the admin page: unexpected request errors, unhandled rejections,
// uncaught exceptions, provider failures. In memory only (it resets when the server restarts; the logs and Sentry are the
// record). Messages are cut and scrubbed: a token in a URL or header never reaches the page.
export interface AdminErrorEntry {
  at: number;
  kind: string;
  message: string;
  where: string | null;
}
const KEEP = 200;
const ring: AdminErrorEntry[] = [];

const scrub = (s: string) =>
  s
    .replace(/(token|st|o|key|secret|authorization)=([^&\s"']+)/gi, '$1=…')
    .replace(/Bearer\s+[A-Za-z0-9._-]+/g, 'Bearer …')
    .slice(0, 400);

/** note a failure; `kind` is a short word (request, rejection, exception, provider, job) */
export function recordError(kind: string, err: unknown, where?: string, now = Date.now()) {
  const message = scrub(err instanceof Error ? `${err.name}: ${err.message}` : String(err));
  ring.push({ at: now, kind, message, where: where ? scrub(where) : null });
  if (ring.length > KEEP) ring.splice(0, ring.length - KEEP);
}
/** newest first */
export const recentErrors = (): AdminErrorEntry[] => [...ring].reverse();
/** for tests */
export const clearErrors = () => void (ring.length = 0);
