// Types for the parts of the test venue that EarnDuel's tests drive in process.
export interface VenueControlResult {
  status: number;
  body: any;
}
export interface Venue {
  control(method: string | undefined, path: string, body: any): VenueControlResult;
  order(session: string | null, order: Record<string, unknown>): VenueControlResult;
  tick(): void;
  deliver(): Promise<void>;
  contests: Map<string, any>;
  accounts: Map<string, any>;
  events: Map<string, any[]>;
  outbox: any[];
  fail: { paused: boolean; dupe: boolean; reorder: boolean; dropNext: number; down: boolean };
  listen(port: number): Promise<number>;
}
export function createVenue(opts?: {
  file?: string | null;
  now?: () => number;
  env?: Record<string, string | undefined>;
  fetch?: (url: string, init: any) => Promise<{ ok: boolean; status: number }>;
  eventsUrl?: string;
  seed?: number;
}): Venue;
