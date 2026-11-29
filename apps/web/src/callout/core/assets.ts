/**
 * Bundled demo assets: the voice clip for each seeded call, the Zuby greeting, and the Live camera stills.
 * Files live in /public/callout. Call `setAssetBase()` if you serve them from somewhere else.
 * GENERATED from the prototype's audio-data.js and watch-media.js.
 */
let BASE = '/callout';
/** Change where the asset files are served from (default '/callout'). */
export function setAssetBase(base: string): void { BASE = base.replace(/\/$/, ''); }
/** Full URL of an asset file. */
export const asset = (file: string): string => `${BASE}/${file}`;

/** One recorded voice clip. */
export interface AudioClip { /** length in seconds */ d: number; /** URL */ readonly src: string }
const clip = (d: number, file: string): AudioClip => ({ d, get src() { return asset(file); } });

/** Voice clips for the seeded calls, keyed `analyst|PAIR|side|timeframe`. */
export const CALL_AUDIO: Record<string, AudioClip> = {
  "chart_witch|BTC|long|4H": clip(8.83, "audio/chart-witch-btc-long-4h.mp3"),
  "macro_mira|ETH|short|1H": clip(7.25, "audio/macro-mira-eth-short-1h.mp3"),
  "sol_sensei|SOL|long|15m": clip(7.72, "audio/sol-sensei-sol-long-15m.mp3"),
  "degen.lily|PEPE|long|5m": clip(9.43, "audio/degen-lily-pepe-long-5m.mp3"),
  "0xkai|TON|short|1H": clip(4.91, "audio/0xkai-ton-short-1h.mp3"),
  "chart_witch|DOGE|long|1D": clip(4.22, "audio/chart-witch-doge-long-1d.mp3"),
  "macro_mira|BTC|short|1H": clip(7.7, "audio/macro-mira-btc-short-1h.mp3"),
  "whale_watch|BTC|long|1D": clip(7.21, "audio/whale-watch-btc-long-1d.mp3"),
  "sol_sensei|ETH|long|4H": clip(7.36, "audio/sol-sensei-eth-long-4h.mp3"),
  "luna.k|SOL|short|1H": clip(7.45, "audio/luna-k-sol-short-1h.mp3"),
  "whale_watch|PEPE|short|4H": clip(6.81, "audio/whale-watch-pepe-short-4h.mp3"),
  "luna.k|DOGE|short|15m": clip(7.53, "audio/luna-k-doge-short-15m.mp3"),
  "0xkai|BTC|long|15m": clip(5.8, "audio/0xkai-btc-long-15m.mp3"),
  "degen.lily|SOL|long|1H": clip(10.92, "audio/degen-lily-sol-long-1h.mp3"),
  "macro_mira|TON|long|4H": clip(5.67, "audio/macro-mira-ton-long-4h.mp3"),
  "whale_watch|ETH|long|1D": clip(6.72, "audio/whale-watch-eth-long-1d.mp3"),
};
/** Zuby's spoken greeting. */
export const GREET: AudioClip = clip(6.17, "audio/greet.mp3");

/** Camera frame and stills used by the Live stage. */
export const MEDIA: Record<string, string> = {
  get zubyCam() { return asset("media/zuby-cam.jpg"); },
  get zubyFace() { return asset("media/zuby-face.jpg"); },
  get bigdaddy() { return asset("media/bigdaddy.jpg"); },
};
