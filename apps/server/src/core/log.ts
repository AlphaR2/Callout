// What the server writes to its logs about a request, with nothing in it that works as a key. A pass link, a viewer's
// socket token and a stage capability all travel in the address (a path segment or a query value), and the default request
// logger writes the whole address: anyone who can read the logs could then open a pass, watch a room or join a stage.
import { randomUUID } from 'node:crypto';

/** query values that are credentials */
const SECRET_PARAMS =
  /([?&](?:token|st|o|key|secret|code|state|signature|assertion|access_token|authorization)=)[^&#\s]*/gi;
/** a path segment that looks like a token (22 to 64 URL-safe characters); room ids (`rm_…`) are not secrets and stay */
const TOKEN_SEGMENT = /\/(?!rm_)[A-Za-z0-9_-]{22,64}(?=\/|\?|#|$)/g;

export function scrubUrl(url: string | undefined): string {
  return (url ?? '').replace(SECRET_PARAMS, '$1…').replace(TOKEN_SEGMENT, '/[token]');
}

/** Fastify's logger settings: the request line scrubbed, and the headers that carry credentials never written. */
export function loggerOptions(level: string) {
  return {
    level,
    redact: {
      paths: [
        'req.headers.authorization',
        'req.headers.cookie',
        'req.headers["x-host-code"]',
        'req.headers["arena-proof"]',
        'req.headers["signature"]',
        'req.headers["signature-input"]',
        'res.headers["set-cookie"]',
      ],
      censor: '[redacted]',
    },
    serializers: {
      req(req: { method?: string; url?: string; headers?: Record<string, unknown>; ip?: string }) {
        const host = req.headers?.host;
        return {
          method: req.method,
          url: scrubUrl(req.url),
          host: typeof host === 'string' ? host : undefined,
          remoteAddress: req.ip,
        };
      },
    },
  };
}

/** a request id: the caller's `x-request-id` when it is a plain short token (a proxy or a test sets one), else a new one */
export function requestId(req: { headers: Record<string, string | string[] | undefined> }): string {
  const given = req.headers['x-request-id'];
  return typeof given === 'string' && /^[\w.-]{8,64}$/.test(given) ? given : randomUUID();
}
