// A fetch that goes out through an HTTP(S) forward proxy (CONNECT), for the calls that must come from one fixed address.
// Node's built-in fetch has no proxy option; undici (the library it is built on) does. Only the calls handed this fetch use
// the proxy: LiveKit, Resend, the price feeds and the rest still go out directly.
import { fetch as undiciFetch, ProxyAgent } from 'undici';

export function proxiedFetch(proxyUrl: string): typeof fetch {
  /* one agent keeps its connections to the proxy alive across calls */
  const agent = new ProxyAgent(proxyUrl);
  return ((input: Parameters<typeof fetch>[0], init?: Parameters<typeof fetch>[1]) =>
    undiciFetch(input as never, { ...(init as object), dispatcher: agent } as never)) as unknown as typeof fetch;
}

/** the proxy's address without its credentials, for logs and the admin page */
export function proxyLabel(proxyUrl: string): string {
  try {
    const u = new URL(proxyUrl);
    return `${u.protocol}//${u.host}`;
  } catch {
    return 'an invalid proxy address';
  }
}
