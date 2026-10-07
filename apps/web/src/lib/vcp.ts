// VCP 1.0, EarnDuel's side of the venue widget (docs/venues/vcp-1.0.md §5): a private MessageChannel with the venue's
// iframe, a fresh single-use launch token on every load and every hello, the contest's clock and trading state, and a
// heartbeat. Nothing the widget says counts toward a score; only the venue's signed server events do.

export type VcpState = 'connecting' | 'ready' | 'fault' | 'replaced' | 'version';

export interface VcpSession {
  /** a fresh launch token (null for a venue that starts from its own session URL) */
  token: string | null;
  contest: string;
  contestName: string;
  seat: string;
  seatName: string;
  account: string | null;
}
export interface VcpOptions {
  frame: HTMLIFrameElement;
  /** the widget's origin, from the venue's registry entry: the port is sent to it and to nothing else */
  origin: string;
  venue: { id: string; name: string };
  mode: 'player' | 'spectator';
  /** called for every hello: must return a session with a never-used token */
  session(): Promise<VcpSession>;
  config: {
    name: string;
    instruments: string[];
    startBalance: number | null;
    maxOpen: number;
    ddCap: number;
    rules: string[];
  };
  onState(s: VcpState, why?: string): void;
  onIntent?(kind: string): void;
}

type Msg = { vcp: string; type: string; id?: string; ts?: number; payload?: Record<string, unknown> };

export class VcpHost {
  private port: MessagePort | null = null;
  private seq = 0;
  private lastPong = 0;
  private ping: ReturnType<typeof setInterval> | null = null;
  private readyTimer: ReturnType<typeof setTimeout> | null = null;
  private closed = false;
  private last: Record<string, unknown> = {};

  constructor(private o: VcpOptions) {}

  /** call on every iframe load: a new channel, a new hello, a new token */
  async connect() {
    this.teardown();
    if (this.closed) return;
    this.o.onState('connecting');
    const ch = new MessageChannel();
    this.port = ch.port1;
    this.port.onmessage = (e: MessageEvent<Msg>) => this.receive(e.data);
    this.port.start();
    this.o.frame.contentWindow?.postMessage({ vcp: '1.0', type: 'vcp.connect' }, this.o.origin, [ch.port2]);
    await this.hello();
    this.send('contest.config', this.o.config);
    // what the widget should already know, replayed after a reconnect
    for (const [type, payload] of Object.entries(this.last)) this.send(type, payload as Record<string, unknown>);
    this.readyTimer = setTimeout(() => this.o.onState('fault', 'The venue did not answer in time.'), 2_500);
    this.lastPong = Date.now();
    this.ping = setInterval(() => {
      this.send('vcp.ping', {});
      if (Date.now() - this.lastPong > 9_000) {
        this.o.onState('fault', 'The venue stopped answering.');
        void this.connect();
      }
    }, 2_000);
  }

  private async hello() {
    let s: VcpSession;
    try {
      s = await this.o.session();
    } catch {
      this.o.onState('fault', 'Could not start your venue session.');
      return;
    }
    const reducedMotion =
      typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.send('vcp.hello', {
      vcp: '1.0',
      host: 'earnduel',
      app: 'earnduel-web',
      mode: this.o.mode,
      venue: this.o.venue,
      session: {
        token: s.token,
        contest: s.contest,
        contestName: s.contestName,
        seat: s.seat,
        seatName: s.seatName,
        delaySec: this.o.mode === 'spectator' ? 60 : 0,
        account: s.account,
      },
      theme: 'dark',
      reducedMotion,
    });
  }

  private receive(m: Msg) {
    if (!m || m.vcp?.split('.')[0] !== '1') {
      if (m?.vcp) {
        this.send('vcp.error', { code: 'version', message: 'EarnDuel speaks VCP 1.x' });
        this.o.onState('version', 'This venue speaks another version of the protocol.');
      }
      return;
    }
    this.lastPong = Date.now();
    switch (m.type) {
      case 'vcp.ready':
        if (this.readyTimer) clearTimeout(this.readyTimer);
        this.o.onState('ready');
        break;
      case 'vcp.pong':
        break;
      case 'session.refresh':
        void this.hello();
        break;
      case 'session.replaced':
        this.o.onState('replaced', 'Your venue opened in another window.');
        break;
      case 'widget.fault':
      case 'vcp.error':
        this.o.onState('fault', String(m.payload?.message ?? 'The venue reported a problem.'));
        break;
      case 'ui.intent':
        this.o.onIntent?.(String(m.payload?.kind ?? ''));
        break;
      default:
        break;
    }
  }

  /** a frame for the widget; kept so a reconnect replays the latest of each */
  update(
    type:
      'clock.frame' | 'trading.state' | 'account.update' | 'standings.update' | 'focus' | 'announce' | 'overlay.zones',
    payload: Record<string, unknown>,
  ) {
    if (type !== 'announce') this.last[type] = payload;
    this.send(type, payload);
  }

  private send(type: string, payload: Record<string, unknown>) {
    this.port?.postMessage({ vcp: '1.0', type, id: 'h' + ++this.seq, ts: Date.now(), payload });
  }

  private teardown() {
    if (this.ping) clearInterval(this.ping);
    if (this.readyTimer) clearTimeout(this.readyTimer);
    this.ping = null;
    this.readyTimer = null;
    this.port?.close();
    this.port = null;
  }

  close() {
    this.closed = true;
    this.teardown();
  }
}
