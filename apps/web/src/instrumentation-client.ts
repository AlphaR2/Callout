// Error reporting for the browser: unhandled errors and rejections on any page go to Sentry, with the page's address
// scrubbed of tokens (lib/scrub.ts). Off unless NEXT_PUBLIC_SENTRY_DSN is set (a build-time variable). No performance
// tracing, no session replay and no personal data: the show is on the server, this is only to hear that a screen broke.
import * as Sentry from '@sentry/browser';
import { scrubUrl } from '@/lib/scrub';

const dsn = process.env.NEXT_PUBLIC_SENTRY_DSN;
if (dsn)
  Sentry.init({
    dsn,
    environment: process.env.NODE_ENV,
    release: process.env.NEXT_PUBLIC_RELEASE,
    sendDefaultPii: false,
    tracesSampleRate: 0,
    /* a flaky connection and a closed socket are the app's normal weather, not bugs */
    ignoreErrors: [/Failed to fetch/i, /NetworkError/i, /Load failed/i, /ResizeObserver loop/i, /AbortError/i],
    beforeSend(event) {
      if (event.request?.url) event.request.url = scrubUrl(event.request.url);
      if (event.request?.headers) delete event.request.headers.Referer;
      return event;
    },
    beforeBreadcrumb(b) {
      const d = b.data as Record<string, unknown> | undefined;
      if (d) for (const k of ['url', 'from', 'to']) if (typeof d[k] === 'string') d[k] = scrubUrl(d[k] as string);
      return b;
    },
  });
