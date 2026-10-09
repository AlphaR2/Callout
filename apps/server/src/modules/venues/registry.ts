// The venues this server knows: their settings from the environment, what each one is (a test venue, NectarFi), and
// how it is shown to a host. Pure: no network, no database. The service (service.ts) runs them.
import { normaliseMarkets } from './fold';

export const MARKETS = ['SOL-PERP', 'BTC-PERP', 'JUP/USDC'];

export interface VenueSettings {
  NODE_ENV: string;
  VENUE_REFERENCE_URL?: string | undefined;
  VENUE_REFERENCE_PUBLIC_URL?: string | undefined;
  VENUE_REFERENCE_SECRET?: string | undefined;
  VENUE_NECTARFI_URL?: string | undefined;
  VENUE_NECTARFI_PUBLIC_URL?: string | undefined;
  VENUE_NECTARFI_WIDGET_PATH?: string | undefined;
  VENUE_NECTARFI_SECRET?: string | undefined;
  VENUE_NECTARFI_CLIENT_ID?: string | undefined;
  VENUE_NECTARFI_JWKS_URL?: string | undefined;
  VENUE_NECTARFI_AUTHORIZE_URL?: string | undefined;
  VENUE_NECTARFI_REDIRECT_URI?: string | undefined;
  VENUE_NECTARFI_MARKETS?: string | undefined;
  VENUE_NECTARFI_FUNDS?: 'paper' | 'real' | undefined;
  /** this server's own public address: what a venue's signed events are checked against */
  ED_PUBLIC_API_URL?: string | undefined;
  ED_ALLOW_UNSIGNED_VENUES?: boolean | undefined;
}

export interface VenueDef {
  id: string;
  name: string;
  dev: boolean;
  paper: boolean;
  /** the contest trades real money: its screen is never framed here and no launch token is made for it (a partner frame,
   *  NectarFi's included, is for paper contests only) */
  realMoney: boolean;
  kind: string;
  blurb: string;
  funds: string;
  fundsLine: string;
  markets: string[];
  startBalance: number;
  apiBase: string;
  publicBase: string;
  widgetPath: string;
  signing: 'hmac' | 'none' | 'ed25519';
  /** where the venue's control API lives under its base address */
  apiPath: string;
  /** a partner that links players with OAuth (NectarFi) */
  oauth?: { clientId: string; jwksUrl: string; authorizeUrl: string; redirectUri: string };
  launch: 'session' | 'token';
  secret: string;
  secretEnv: string;
  status: 'ready' | 'awaiting';
  note?: string;
  brand: { color: string; letter: string };
  eligibility: string;
}

export function venueRegistry(env: VenueSettings): Record<string, VenueDef> {
  const prod = env.NODE_ENV === 'production';
  const refReady = !!env.VENUE_REFERENCE_URL || !prod;
  const nOauth =
    env.VENUE_NECTARFI_CLIENT_ID &&
    env.VENUE_NECTARFI_JWKS_URL &&
    env.VENUE_NECTARFI_AUTHORIZE_URL &&
    env.VENUE_NECTARFI_REDIRECT_URI
      ? {
          clientId: env.VENUE_NECTARFI_CLIENT_ID,
          jwksUrl: env.VENUE_NECTARFI_JWKS_URL,
          authorizeUrl: env.VENUE_NECTARFI_AUTHORIZE_URL,
          redirectUri: env.VENUE_NECTARFI_REDIRECT_URI,
        }
      : null;
  /* VCP names markets by bare symbol (SOL, BTC); a list written SOL-PERP,BTC-PERP is read the same */
  const nMarkets = normaliseMarkets(env.VENUE_NECTARFI_MARKETS);
  /* NectarFi launches a partner's frame for paper contests only: a real-money setting is never offered to hosts */
  const nReal = env.VENUE_NECTARFI_FUNDS === 'real';
  return {
    reference: {
      id: 'reference',
      name: 'Test venue',
      dev: true,
      paper: false,
      realMoney: false,
      kind: 'perp-dex',
      blurb:
        'A stand-in partner for building venue support (developers only): a venue in its own iframe, with its own accounts, orders and signed events.',
      funds: 'paper',
      fundsLine: '10,000 paper credit per player, made by the venue',
      markets: MARKETS,
      startBalance: 10000,
      apiBase: env.VENUE_REFERENCE_URL ?? 'http://localhost:4175',
      publicBase: env.VENUE_REFERENCE_PUBLIC_URL ?? 'http://127.0.0.1:4175',
      widgetPath: '/widget',
      apiPath: '/api/earnduel/v1',
      signing: env.VENUE_REFERENCE_SECRET ? 'hmac' : 'none',
      launch: 'session',
      secret: env.VENUE_REFERENCE_SECRET ?? '',
      secretEnv: 'VENUE_REFERENCE_SECRET',
      status: refReady ? 'ready' : 'awaiting',
      ...(refReady
        ? {}
        : {
            note: 'Developers only: set VENUE_REFERENCE_URL and VENUE_REFERENCE_PUBLIC_URL to where the test venue runs.',
          }),
      brand: { color: '#F5B83D', letter: 'R' },
      eligibility: 'Anyone: paper money only',
    },
    nectarfi: {
      id: 'nectarfi',
      name: 'NectarFi',
      dev: false,
      paper: false,
      realMoney: nReal,
      kind: 'app',
      blurb: 'A crypto and banking app. Players trade inside NectarFi’s own screen on a contest account.',
      funds: nReal ? 'real' : 'paper',
      fundsLine: nReal
        ? 'Real funds: NectarFi runs these contests only in its own app, never inside EarnDuel'
        : 'Paper credit per player, made by NectarFi for the contest',
      markets: nMarkets,
      startBalance: 10000,
      apiBase: env.VENUE_NECTARFI_URL ?? '',
      publicBase: env.VENUE_NECTARFI_PUBLIC_URL ?? '',
      widgetPath: env.VENUE_NECTARFI_WIDGET_PATH ?? '/earnduel',
      apiPath: '/arena/v1/venues/earnduel',
      signing: 'ed25519',
      ...(nOauth ? { oauth: nOauth } : {}),
      launch: 'token',
      secret: '',
      secretEnv: 'ED_CONTROL_KEY',
      status:
        !nReal && env.VENUE_NECTARFI_URL && env.VENUE_NECTARFI_PUBLIC_URL && nOauth && nMarkets.length
          ? 'ready'
          : 'awaiting',
      note: nReal
        ? 'Not offered: NectarFi’s screen is framed here for paper contests only (VENUE_NECTARFI_FUNDS=real).'
        : 'Waiting for NectarFi’s widget address, keys and sandbox.',
      brand: { color: '#F4C542', letter: 'N' },
      eligibility: 'Set by NectarFi (light verification)',
    },
  };
}

export const pub = (v: VenueDef) => ({
  id: v.id,
  name: v.name,
  paper: v.paper,
  dev: v.dev,
  kind: v.kind,
  blurb: v.blurb,
  funds: v.funds,
  fundsLine: v.fundsLine,
  markets: v.markets,
  startBalance: v.startBalance,
  status: v.status,
  brand: v.brand,
  eligibility: v.eligibility,
  note: v.note ?? null,
});
