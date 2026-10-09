// `pnpm --filter @earnduel/server doctor`: check the server's settings before it starts (or before a deploy), by
// provider, without ever printing a value. It runs the same validation the server runs at boot (core/env.ts), then lists
// what each part of the platform still needs. Exit code 1 when the settings are invalid or something required is missing.
import { loadEnv } from '../core/env';

const e = process.env;
const set = (k: string) => !!e[k]?.trim();
const prod = e.NODE_ENV === 'production';

let problems = 0;
const line = (ok: boolean | null, label: string, why = '') => {
  if (ok === false) problems++;
  console.log(`${ok === null ? '–' : ok ? '✓' : '✗'} ${label}${why ? '  ' + why : ''}`);
};
const group = (title: string) => console.log(`\n${title}`);

group('Settings');
try {
  loadEnv();
  line(
    true,
    'the server’s settings are valid',
    prod ? '(production rules applied)' : '(development rules: production adds more)',
  );
} catch (err) {
  line(false, 'the server’s settings are not valid');
  console.log(String((err as Error).message).replace(/^/gm, '    '));
}

group('Core');
line(
  set('DATABASE_URL'),
  'DATABASE_URL (Postgres/Neon, the direct non-pooled URL)',
  set('DATABASE_URL') ? '' : 'unset: PGlite on disk, local runs only',
);
line(set('ROOM_SIGNING_SECRET') && e.ROOM_SIGNING_SECRET!.length >= 32, 'ROOM_SIGNING_SECRET (32+ characters)');
line(set('HOST_ACCESS_CODE'), 'HOST_ACCESS_CODE', 'unset: anyone can create rooms');
line(/^https:\/\//.test(e.APP_ORIGIN ?? ''), 'APP_ORIGIN is https', e.APP_ORIGIN ?? 'unset');
line(set('ED_PUBLIC_API_URL'), 'ED_PUBLIC_API_URL (this server’s public address)');
line(set('SENTRY_DSN') || null, 'SENTRY_DSN', 'errors are not reported without it');
line(
  e.ED_ONE_SERVER !== '1' || null,
  'ED_ONE_SERVER is unset',
  'set to 1 it blocks deploys that overlap (Render, Railway)',
);
line(
  /max-old-space-size/.test(e.NODE_OPTIONS ?? ''),
  'NODE_OPTIONS sets --max-old-space-size',
  'without it Node picks its own heap limit and aborts (exit 134) when it is reached',
);

group('Video and broadcast');
line(
  ['LIVEKIT_URL', 'LIVEKIT_API_KEY', 'LIVEKIT_API_SECRET'].every(set),
  'LiveKit (LIVEKIT_URL, _API_KEY, _API_SECRET)',
);
line(['R2_ACCOUNT_ID', 'R2_ACCESS_KEY', 'R2_SECRET', 'R2_BUCKET'].every(set), 'R2 (account, keys, bucket)');
line(set('R2_PUBLIC_URL'), 'R2_PUBLIC_URL (the watch page plays the stream from here)');

group('Email');
line(set('RESEND_API_KEY'), 'RESEND_API_KEY');
line(set('ED_MAIL_FROM'), 'ED_MAIL_FROM', 'the sending domain must be verified in Resend');

group('NectarFi');
const nf = set('VENUE_NECTARFI_URL');
line(nf || null, 'VENUE_NECTARFI_URL', nf ? '' : 'not configured (the venue shows as awaiting)');
if (nf)
  for (const k of [
    'VENUE_NECTARFI_PUBLIC_URL',
    'VENUE_NECTARFI_CLIENT_ID',
    'VENUE_NECTARFI_JWKS_URL',
    'VENUE_NECTARFI_AUTHORIZE_URL',
    'VENUE_NECTARFI_REDIRECT_URI',
    'VENUE_NECTARFI_MARKETS',
    'ED_LAUNCH_KEY',
    'ED_ASSERT_KEY',
    'ED_CONTROL_KEY',
  ])
    line(set(k), k);

console.log(problems ? `\n${problems} thing(s) to fix` : '\nnothing missing');
process.exit(problems ? 1 : 0);
