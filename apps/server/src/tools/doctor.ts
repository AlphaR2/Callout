// `pnpm env:check`: check the server's settings before it starts (or before a deploy), by
// provider, without ever printing a value. It runs the same validation the server runs at boot (core/env.ts), then lists
// what each part of the platform still needs. Exit code 1 when the settings are invalid or something required is missing.
import { loadEnv } from '../core/env';
import { MAINNET_NEEDS } from '../modules/pmarkets/usdc-config';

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

group('Sign-in');
line(set('BETTER_AUTH_SECRET') && e.BETTER_AUTH_SECRET!.trim().length >= 32, 'BETTER_AUTH_SECRET (32+ characters)');
line(
  /^https:\/\//.test(e.ED_AUTH_URL ?? ''),
  'ED_AUTH_URL is https (this server’s address for sign-in)',
  e.ED_AUTH_URL ?? 'unset',
);
line(set('ED_COOKIE_DOMAIN') || null, 'ED_COOKIE_DOMAIN', 'unset: the session cookie stays on the server’s own host');
line(
  set('GOOGLE_CLIENT_ID') && set('GOOGLE_CLIENT_SECRET') ? true : null,
  'GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET',
  'unset: Google sign-in is off (email codes still work)',
);
if (set('HOST_ACCESS_CODE')) line(null, 'HOST_ACCESS_CODE is no longer read', 'hosts sign in now; remove it');

group('Video and broadcast');
line(
  ['LIVEKIT_URL', 'LIVEKIT_API_KEY', 'LIVEKIT_API_SECRET'].every(set),
  'LiveKit (LIVEKIT_URL, _API_KEY, _API_SECRET)',
);
line(['R2_ACCOUNT_ID', 'R2_ACCESS_KEY', 'R2_SECRET', 'R2_BUCKET'].every(set), 'R2 (account, keys, bucket)');
line(set('R2_PUBLIC_URL'), 'R2_PUBLIC_URL (the watch page plays the stream from here)');
line(
  e.ED_BROADCAST_ACCESS !== 'everyone' || null,
  'broadcast access: by admin grant',
  'ED_BROADCAST_ACCESS=everyone lets every host broadcast (each battle still needs its switch)',
);

line(
  null,
  e.ED_BROADCAST_MONTHLY_MIN
    ? `monthly broadcast limit: ${e.ED_BROADCAST_MONTHLY_MIN} minutes a person`
    : 'no default monthly broadcast limit',
  'ED_BROADCAST_MONTHLY_MIN caps every person; an admin can also give one person their own limit',
);

group('Admin area');
{
  const admin = ['ADMIN_EMAIL', 'ADMIN_PASSCODE_HASH', 'ADMIN_SIGNING_SECRET'];
  const n = admin.filter(set).length;
  if (n === 0)
    line(null, 'the admin area is off', 'set ADMIN_EMAIL, ADMIN_PASSCODE_HASH and ADMIN_SIGNING_SECRET to turn it on');
  else if (n < 3)
    line(false, 'the admin area needs all three settings', 'missing: ' + admin.filter((k) => !set(k)).join(', '));
  else {
    line(true, 'the admin area is on', 'super admin: ' + e.ADMIN_EMAIL!.trim().toLowerCase());
    line(
      e.ADMIN_SIGNING_SECRET!.trim().length >= 32,
      'ADMIN_SIGNING_SECRET (32+ characters)',
      'a short secret makes admin tokens guessable',
    );
    line(
      /^scrypt[:$]/.test(e.ADMIN_PASSCODE_HASH!.trim()),
      'ADMIN_PASSCODE_HASH is a scrypt hash',
      'make one with pnpm admin:hash',
    );
  }
}

group('Prices');
line(
  set('PHOENIX_AUTH_SECRET') || null,
  'PHOENIX_AUTH_SECRET (signed-in Phoenix session)',
  'unset: Phoenix is asked anonymously, at its lower limits',
);
line(
  set('COINGECKO_API_KEY') || null,
  'COINGECKO_API_KEY (the markets beside Perps, and market pages)',
  'unset: the asset sheet has Perps only',
);
line(
  set('KOBO_API_KEY') || null,
  'KOBO_API_KEY (the Nigerian stocks tab, priced by NGX through Kobo Terminal)',
  'unset: no Nigeria tab',
);

group('Wallets');
line(
  (set('PRIVY_APP_ID') && set('PRIVY_APP_SECRET')) || null,
  'PRIVY_APP_ID and PRIVY_APP_SECRET ("Create a wallet")',
  'unset: people can connect their own wallet only',
);

group('USDC questions (pm-AMM)');
if (!set('ED_PM_CHAIN')) line(null, 'ED_PM_CHAIN', 'unset: coin questions only');
else {
  const missing = (process.env.ED_PM_CHAIN === 'mainnet-beta' ? MAINNET_NEEDS : (['ED_PM_SERVER_KEY'] as const)).filter(
    (k) => !set(k),
  );
  line(
    missing.length === 0,
    `ED_PM_CHAIN=${process.env.ED_PM_CHAIN}`,
    missing.length ? `off until set: ${missing.join(', ')}` : '',
  );
}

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
    'VENUE_NECTARFI_PROXY_URL',
    'ED_LAUNCH_KEY',
    'ED_ASSERT_KEY',
    'ED_CONTROL_KEY',
  ])
    line(set(k), k);

/* the three keys, loaded the way the server loads them: a malformed JWK, a wrong key id prefix or one key in two roles is said here, not at deploy */
if (nf && set('ED_LAUNCH_KEY') && set('ED_ASSERT_KEY') && set('ED_CONTROL_KEY')) {
  try {
    const { launchService } = await import('../modules/venues/launch');
    const svc = await launchService(process.env as never);
    line(true, 'the three signing keys load', `kids: ${svc.kids.launch}, ${svc.kids.assert}, ${svc.kids.control}`);
  } catch (err) {
    line(false, 'the signing keys do not load', String((err as Error).message));
  }
}
if (set('VENUE_NECTARFI_PROXY_URL')) {
  const { proxyLabel } = await import('../core/proxy');
  line(true, 'NectarFi calls go through the forward proxy', proxyLabel(e.VENUE_NECTARFI_PROXY_URL!));
  console.log('    its address is the one NectarFi must allowlist (curl -x <proxy> https://ifconfig.me shows it)');
} else if (nf)
  console.log(
    "\n(no VENUE_NECTARFI_PROXY_URL: NectarFi sees this server's own address, which must be the one it allowlists)",
  );

console.log(problems ? `\n${problems} thing(s) to fix` : '\nnothing missing');
process.exit(problems ? 1 : 0);
