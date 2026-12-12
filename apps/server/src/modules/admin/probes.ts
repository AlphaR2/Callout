// Provider probes: one cheap, read-only check per outside service the server depends on, each with a time limit and a
// plain result. The same function feeds the command line (`pnpm probe`, src/tools/probe.ts) and, later, the admin page,
// so a laptop, CI and the dashboard all say the same thing. A probe never throws and never writes anything.
import type { PhoenixHttp } from '../feeds/phoenix-auth';
import { JUPITER_PRICE, MARKETS, PHOENIX_REST } from '@earnduel/paper';
import { AwsClient } from 'aws4fetch';
import { RoomServiceClient } from 'livekit-server-sdk';
import type { Env } from '../../core/env';
import { cloudflareStream } from '../video/cloudflare-stream';

export type ProbeStatus = 'ok' | 'degraded' | 'down' | 'skipped';
export interface ProbeResult {
  id: string;
  name: string;
  status: ProbeStatus;
  /** round trip in ms; null when nothing was sent */
  ms: number | null;
  /** one plain sentence: what was checked, or why it is not ok */
  detail: string;
}

export interface ProbeDeps {
  /** the server's way of asking Phoenix, so the check is made as the feed is: signed in, or anonymous */
  phoenix?: PhoenixHttp;
  /** a trivial database query (the server passes its own; the CLI opens a connection when DATABASE_URL is set) */
  db?: () => Promise<void>;
  fetch?: typeof fetch;
  /** the fetch for calls to NectarFi (through its forward proxy when one is set): its key set answers partner addresses only */
  venueFetch?: typeof fetch;
  /** per probe, ms (default 6000) */
  timeoutMs?: number;
}

type Check = () => Promise<Pick<ProbeResult, 'status' | 'detail'>>;

/** run one check with a time limit; whatever it does, the answer is a ProbeResult */
async function run(id: string, name: string, limit: number, check: Check): Promise<ProbeResult> {
  const t0 = Date.now();
  let timer: NodeJS.Timeout | undefined;
  try {
    const r = await Promise.race([
      check(),
      new Promise<never>((_, rej) => {
        timer = setTimeout(() => rej(new Error(`no answer in ${limit / 1000} s`)), limit);
      }),
    ]);
    return { id, name, ...r, ms: Date.now() - t0 };
  } catch (e) {
    return { id, name, status: 'down', ms: Date.now() - t0, detail: String((e as Error)?.message ?? e).slice(0, 200) };
  } finally {
    clearTimeout(timer);
  }
}
const skipped = (id: string, name: string, why: string): ProbeResult => ({
  id,
  name,
  status: 'skipped',
  ms: null,
  detail: why,
});

/** a provider's public status page (Statuspage format): what the provider says about itself */
const STATUS_PAGES: Array<[string, string, string]> = [
  ['status-render', 'Render (their status page)', 'https://status.render.com/api/v2/status.json'],
  ['status-vercel', 'Vercel (their status page)', 'https://www.vercel-status.com/api/v2/status.json'],
  ['status-livekit', 'LiveKit (their status page)', 'https://livekit.statuspage.io/api/v2/status.json'],
  ['status-resend', 'Resend (their status page)', 'https://resend-status.com/api/v2/status.json'],
  ['status-cloudflare', 'Cloudflare (their status page)', 'https://www.cloudflarestatus.com/api/v2/status.json'],
];

export async function runProbes(env: Env, deps: ProbeDeps = {}): Promise<ProbeResult[]> {
  const F = deps.fetch ?? globalThis.fetch;
  const limit = deps.timeoutMs ?? 6000;
  const get = (url: string, init: RequestInit = {}) => F(url, { ...init, signal: AbortSignal.timeout(limit) });
  const jobs: Array<Promise<ProbeResult>> = [];

  /* ---- our own pieces ---- */
  jobs.push(
    deps.db
      ? run('postgres', 'Postgres (Neon)', limit, async () => {
          await deps.db!();
          return { status: 'ok', detail: 'answered select 1' };
        })
      : Promise.resolve(
          skipped('postgres', 'Postgres (Neon)', env.DATABASE_URL ? 'not asked' : 'DATABASE_URL is not set (PGlite)'),
        ),
  );
  if (env.ED_PUBLIC_API_URL)
    jobs.push(
      run('server', 'This server (/v1/ready)', limit, async () => {
        const r = await get(env.ED_PUBLIC_API_URL!.replace(/\/$/, '') + '/v1/ready');
        const j = (await r.json().catch(() => null)) as { ready?: boolean; engine?: string; heapMb?: number } | null;
        return r.ok && j?.ready
          ? { status: 'ok', detail: `ready, engine ${j.engine}, heap ${j.heapMb} MB` }
          : { status: 'down', detail: `HTTP ${r.status}${j?.engine ? ', engine ' + j.engine : ''}` };
      }),
    );
  jobs.push(
    run('web', 'Web app (APP_ORIGIN)', limit, async () => {
      const r = await get(env.APP_ORIGIN);
      return r.ok ? { status: 'ok', detail: `HTTP ${r.status}` } : { status: 'down', detail: `HTTP ${r.status}` };
    }),
  );

  /* ---- video ---- */
  jobs.push(
    env.LIVEKIT_URL && env.LIVEKIT_API_KEY && env.LIVEKIT_API_SECRET
      ? run('livekit', 'LiveKit (rooms API)', limit, async () => {
          const svc = new RoomServiceClient(
            env.LIVEKIT_URL!.replace(/^wss:/, 'https:').replace(/^ws:/, 'http:'),
            env.LIVEKIT_API_KEY,
            env.LIVEKIT_API_SECRET,
          );
          const rooms = await svc.listRooms();
          return { status: 'ok', detail: `credentials work, ${rooms.length} room(s) open now` };
        })
      : Promise.resolve(skipped('livekit', 'LiveKit (rooms API)', 'LIVEKIT_* is not set')),
  );

  if (env.CF_STREAM_API_TOKEN) {
    const stream = cloudflareStream(env, F);
    jobs.push(
      stream.ready
        ? run('stream', 'Cloudflare Stream (viewer stream)', limit, async () => {
            await stream.check();
            return { status: 'ok', detail: `token works; ${stream.lowLatency ? 'low-latency HLS' : 'standard HLS'}` };
          })
        : Promise.resolve(
            skipped(
              'stream',
              'Cloudflare Stream (viewer stream)',
              'needs CF_STREAM_ACCOUNT_ID (or R2_ACCOUNT_ID) and CF_STREAM_CUSTOMER_CODE too',
            ),
          ),
    );
  } else
    jobs.push(
      Promise.resolve(
        skipped(
          'stream',
          'Cloudflare Stream (viewer stream)',
          'CF_STREAM_API_TOKEN is not set: viewers watch the R2 stream',
        ),
      ),
    );

  /* ---- storage ---- */
  jobs.push(
    env.R2_ACCOUNT_ID && env.R2_ACCESS_KEY && env.R2_SECRET && env.R2_BUCKET
      ? run('r2', 'Cloudflare R2 (bucket)', limit, async () => {
          const aws = new AwsClient({
            accessKeyId: env.R2_ACCESS_KEY!,
            secretAccessKey: env.R2_SECRET!,
            service: 's3',
            region: 'auto',
          });
          const r = await aws.fetch(
            `https://${env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com/${env.R2_BUCKET}?list-type=2&max-keys=1`,
            { signal: AbortSignal.timeout(limit) },
          );
          return r.ok
            ? { status: 'ok', detail: 'bucket listed with the server’s keys' }
            : { status: 'down', detail: `HTTP ${r.status}: the keys or the bucket name are wrong` };
        })
      : Promise.resolve(skipped('r2', 'Cloudflare R2 (bucket)', 'R2_* is not set')),
  );
  jobs.push(
    env.R2_PUBLIC_URL
      ? run('r2-public', 'R2 public address (watch page)', limit, async () => {
          /* an object that does not exist: the bucket answers (404), a wrong address or a closed bucket does not (other) */
          const r = await get(env.R2_PUBLIC_URL!.replace(/\/$/, '') + '/live/__probe__/live.m3u8');
          return r.status === 404 || r.status === 200
            ? { status: 'ok', detail: `bucket answers (HTTP ${r.status})` }
            : { status: 'down', detail: `HTTP ${r.status}: the public address is not serving the bucket` };
        })
      : Promise.resolve(skipped('r2-public', 'R2 public address (watch page)', 'R2_PUBLIC_URL is not set')),
  );

  /* ---- mail ---- */
  jobs.push(
    env.RESEND_API_KEY
      ? run('resend', 'Resend (email)', limit, async () => {
          const r = await get('https://api.resend.com/domains', {
            headers: { authorization: `Bearer ${env.RESEND_API_KEY}` },
          });
          if (r.status === 401 || r.status === 403)
            return {
              status: 'degraded',
              detail: 'the key can send but not list domains (a sending-only key): sending is not checked',
            };
          if (!r.ok) return { status: 'down', detail: `HTTP ${r.status}` };
          const j = (await r.json().catch(() => null)) as { data?: Array<{ name: string; status: string }> } | null;
          const verified = (j?.data ?? []).filter((d) => d.status === 'verified').map((d) => d.name);
          const from = /@([^>\s]+)/.exec(env.ED_MAIL_FROM ?? '')?.[1];
          return from && !verified.includes(from)
            ? {
                status: 'degraded',
                detail: `${from} is not a verified sending domain (verified: ${verified.join(', ') || 'none'})`,
              }
            : { status: 'ok', detail: `key works; verified domains: ${verified.join(', ') || 'none'}` };
        })
      : Promise.resolve(skipped('resend', 'Resend (email)', 'RESEND_API_KEY is not set')),
  );

  /* ---- prices ---- */
  jobs.push(
    run('phoenix', 'Phoenix (price feed, REST)', limit, async () => {
      const phoenix = deps.phoenix;
      const r = phoenix
        ? await phoenix.get('/v1/view/exchange/markets', limit)
        : await get(PHOENIX_REST + '/v1/view/exchange/markets');
      const as = phoenix?.state() ?? 'anonymous';
      return r.ok
        ? { status: 'ok', detail: `market list answered (${as})` }
        : { status: 'down', detail: `HTTP ${r.status}` };
    }),
  );
  jobs.push(
    env.COINGECKO_API_KEY
      ? run('coingecko', 'CoinGecko (markets beside Perps)', limit, async () => {
          const r = await get('https://pro-api.coingecko.com/api/v3/key', {
            headers: { 'x-cg-pro-api-key': env.COINGECKO_API_KEY! },
          });
          if (!r.ok) return { status: 'down', detail: `HTTP ${r.status}` };
          const k = (await r.json()) as { current_remaining_monthly_calls?: number; monthly_call_credit?: number };
          const left = k.current_remaining_monthly_calls ?? 0,
            all = k.monthly_call_credit ?? 0;
          return {
            status: all && left < all * 0.05 ? 'degraded' : 'ok',
            detail: `${left.toLocaleString('en-US')} of ${all.toLocaleString('en-US')} calls left this month`,
          };
        })
      : Promise.resolve(skipped('coingecko', 'CoinGecko (markets beside Perps)', 'COINGECKO_API_KEY is not set')),
  );
  jobs.push(
    env.KOBO_API_KEY
      ? run('kobo', 'Kobo Terminal (Nigerian stocks, NGX)', limit, async () => {
          const r = await get('https://koboterminal.com/api/ngxdata/market-status', {
            headers: { 'X-API-Key': env.KOBO_API_KEY! },
          });
          if (r.status === 401 || r.status === 403)
            return { status: 'down', detail: `the key was refused (HTTP ${r.status})` };
          if (r.status === 429) return { status: 'degraded', detail: 'rate limit reached (HTTP 429)' };
          if (!r.ok) return { status: 'down', detail: `HTTP ${r.status}` };
          const k = (await r.json()) as { data?: { status?: string } };
          return { status: 'ok', detail: `NGX is ${(k.data?.status ?? 'unknown').toLowerCase()}` };
        })
      : Promise.resolve(skipped('kobo', 'Kobo Terminal (Nigerian stocks, NGX)', 'KOBO_API_KEY is not set')),
  );
  jobs.push(
    run('jupiter', 'Jupiter (independent price)', limit, async () => {
      const mint = MARKETS.SOL?.mint;
      const r = await get(
        `${JUPITER_PRICE}?ids=${mint}`,
        env.JUPITER_API_KEY ? { headers: { 'x-api-key': env.JUPITER_API_KEY } } : {},
      );
      return r.ok
        ? { status: 'ok', detail: 'price answered' }
        : r.status === 429
          ? { status: 'degraded', detail: 'rate limited (set JUPITER_API_KEY for a higher limit)' }
          : { status: 'down', detail: `HTTP ${r.status}` };
    }),
  );

  /* ---- NectarFi ---- */
  if (env.VENUE_NECTARFI_URL) {
    if (env.VENUE_NECTARFI_JWKS_URL)
      jobs.push(
        run('nectarfi-api', 'NectarFi API (their key set)', limit, async () => {
          const r = await (deps.venueFetch ?? F)(env.VENUE_NECTARFI_JWKS_URL!, { signal: AbortSignal.timeout(limit) });
          /* their key set answers partner addresses only: from anywhere else a 403 means "up, and we are not allowed" */
          if (r.status === 403)
            return {
              status: 'degraded',
              detail: 'up, but this address is not on their partner list (expected off the server)',
            };
          const j = (await r.json().catch(() => null)) as { keys?: unknown[] } | null;
          return r.ok && j?.keys?.length
            ? { status: 'ok', detail: `${j.keys.length} signing key(s) published` }
            : { status: 'down', detail: `HTTP ${r.status}` };
        }),
      );
    if (env.VENUE_NECTARFI_PUBLIC_URL)
      jobs.push(
        run('nectarfi-widget', 'NectarFi widget page', limit, async () => {
          const r = await get(env.VENUE_NECTARFI_PUBLIC_URL!.replace(/\/$/, '') + env.VENUE_NECTARFI_WIDGET_PATH);
          if (!r.ok) return { status: 'down', detail: `HTTP ${r.status}` };
          const csp = r.headers.get('content-security-policy') ?? '';
          const xfo = r.headers.get('x-frame-options');
          const host = new URL(env.APP_ORIGIN).host;
          const framed = /frame-ancestors[^;]*/i.exec(csp)?.[0] ?? '';
          return xfo || !framed.includes(host)
            ? {
                status: 'down',
                detail: `it will not let ${host} frame it (frame-ancestors: ${framed || 'none'}, x-frame-options: ${xfo ?? 'none'})`,
              }
            : { status: 'ok', detail: `served, and ${host} may frame it` };
        }),
      );
  } else jobs.push(Promise.resolve(skipped('nectarfi-api', 'NectarFi', 'VENUE_NECTARFI_URL is not set')));

  /* ---- what the providers say about themselves ---- */
  for (const [id, name, url] of STATUS_PAGES)
    jobs.push(
      run(id, name, limit, async () => {
        const r = await get(url);
        const j = (await r.json().catch(() => null)) as {
          page?: { updated_at?: string };
          status?: { indicator?: string; description?: string };
        } | null;
        const ind = j?.status?.indicator;
        if (!r.ok || !ind) return { status: 'degraded', detail: `status page not readable (HTTP ${r.status})` };
        /* a page that has not updated in days says nothing (one provider's feed was frozen for months): not a signal either way */
        const updated = Date.parse(j?.page?.updated_at ?? '');
        if (Number.isFinite(updated) && Date.now() - updated > 3 * 86_400_000)
          return {
            status: 'degraded',
            detail: `their status page last updated ${new Date(updated).toISOString().slice(0, 10)}: not a reliable signal`,
          };
        return {
          status: ind === 'none' ? 'ok' : ind === 'minor' ? 'degraded' : 'down',
          detail: j?.status?.description ?? ind,
        };
      }),
    );
  return Promise.all(jobs);
}
