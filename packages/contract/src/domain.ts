// The room contract: one contest room as the server keeps it, and the ledger it writes.
// Ported from the V7 JSON Schemas (contract/schema/*.json at tag v7-final). Objects are strict: an unknown field is refused.
import { z } from 'zod';

export const roomId = z.string().regex(/^rm_[0-9a-z]{10,32}$/, 'a room id');
export const passId = z.string().regex(/^ps_[0-9a-z]{8,32}$/, 'a pass id');
/** C-01 is the host's seat; C-02 … C-17 the players. */
export const seatCode = z.string().regex(/^C-[0-9]{2}$/, 'a seat code');
/** One EarnDuel id per host (an anonymous id the host's browser keeps). */
export const edId = z.string().regex(/^ed_[0-9a-z]{6,32}$/, 'an EarnDuel id');
/** An unguessable pass token (192 bits, base64url). The server stores only its hash. */
export const passToken = z.string().regex(/^[A-Za-z0-9_-]{22,64}$/, 'a pass token');
/** Milliseconds since the Unix epoch, on the server's clock. */
export const ms = z.number().int().min(0);
/** paper = Paper (EarnDuel's own engine), floor = Open Floor, canvas = Venues. */
export const play = z.enum(['paper', 'floor', 'canvas']);
/** A person's or room's display name: it reaches overlays, so it is length-limited and carries no markup. */
export const displayName = z
  .string()
  .min(1)
  .max(48)
  .regex(/^[^<>\u0000-\u001f]*$/, 'no markup');
/** A ledger chain hash: 64 hex (SHA-256), or 14 hex from the V7 browser's offline ledger. */
export const chainHashHex = z.string().regex(/^([0-9a-f]{14}|[0-9a-f]{64})$/);
export const fieldSize = z.union([z.literal(1), z.literal(2), z.literal(4), z.literal(8), z.literal(16)]);

export const passStatus = z.enum(['sent', 'opened', 'accepted', 'joined', 'ready', 'revoked']);
/** queued: the email job is waiting to run (pass emails go through the job queue). */
export const mailStatus = z.enum(['queued', 'sent', 'outbox', 'not_configured', 'failed']);

export const passMail = z
  .object({ status: mailStatus, at: ms, id: z.string().optional(), why: z.string().optional() })
  .strict();
/** The host's door: waiting (said ready), admitted (let in: the bell includes them) or sentback (with a reason). */
export const admit = z
  .object({ state: z.enum(['waiting', 'admitted', 'sentback']), why: z.string().max(140).optional(), at: ms })
  .strict();
export const devices = z.object({ camera: z.boolean().optional(), mic: z.boolean().optional() }).strict();

export const pass = z
  .object({
    id: passId,
    /** Only in the host's own view and the invitee's link; never in a viewer's snapshot. */
    token: passToken.optional(),
    name: displayName,
    contact: z.string().max(120).optional(),
    seat: seatCode.optional(),
    person: edId.optional(),
    status: passStatus,
    history: z.array(z.object({ status: passStatus, at: ms, sim: z.boolean().optional() }).strict()).min(1),
    createdAt: ms,
    mail: passMail.optional(),
    admit: admit.nullable().optional(),
    /** When the invitee left: the seat is theirs again before the bell, gone after it. */
    left: ms.nullable().optional(),
    devices: devices.optional(),
  })
  .strict();

export const book = z
  .object({
    equity: z.number().optional(),
    net: z.number().optional(),
    retPct: z.number().optional(),
    ddPct: z.number().min(0).optional(),
    ed: z.number().optional(),
    trades: z.number().int().min(0).optional(),
    elig: z.boolean().optional(),
  })
  .strict();

export const seatState = z.enum(['empty', 'joined', 'ready', 'live', 'hold', 'out', 'through', 'left']);
/** the seat's video connection, as LiveKit reports it (webhooks). on: connected · left: closed it
 *  themselves · dropped: the connection was lost. camera/mic: whether that track is published. */
export const seatMedia = z
  .object({
    state: z.enum(['on', 'left', 'dropped']),
    at: ms,
    camera: z.boolean().optional(),
    mic: z.boolean().optional(),
  })
  .strict();
export const seat = z
  .object({
    code: seatCode,
    name: displayName,
    role: z.enum(['host', 'player']),
    person: edId.optional(),
    pass: passId.optional(),
    state: seatState,
    sim: z.boolean().optional(),
    consent: ms.optional(),
    book: book.optional(),
    media: seatMedia.optional(),
  })
  .strict();

export const round = z
  .object({
    n: z.number().int().min(1),
    name: z.string().max(32),
    min: z.number().int().min(1).max(120),
    state: z.enum(['waiting', 'live', 'hold', 'done']),
    from: ms.optional(),
    to: ms.optional(),
    holdMs: z.number().int().min(0).optional(),
    keep: z.number().int().min(1).max(16).optional(),
    result: z
      .array(
        z
          .object({
            seat: seatCode,
            rank: z.number().int().min(1),
            ed: z.number().optional(),
            net: z.number().optional(),
            out: z.boolean().optional(),
            /** the share of the round's eligible time the seat had a trade open, in per cent; under 75 is marked, and the place is still the result */
            openPct: z.number().optional(),
            dq: z.boolean().optional(),
            /** realised profit as a share of the starting balance, in per cent; the deepest fall from the peak, in per cent
             *  (open trades counted); closing fills made and how many made money after fees; the seat hit the lock */
            retPct: z.number().optional(),
            ddPct: z.number().optional(),
            fills: z.number().int().min(0).optional(),
            wins: z.number().int().min(0).optional(),
            losses: z.number().int().min(0).optional(),
            locked: z.boolean().optional(),
            /** Callout (a Paper room): the round's Edge, and whether it counts (what placed the seat) */
            edge: z.number().int().nullable().optional(),
            edgeOk: z.boolean().optional(),
          })
          .strict(),
      )
      .optional(),
  })
  .strict();

/** A table of up to four in a Fours show: the top two go through. A single final is one heat. */
export const heat = z
  .object({
    id: z.string().regex(/^ht_[0-9a-z]{2,32}$/),
    /** round: one round of a Callout bout (the same seats each round, fresh accounts; a seat out sits the rest out) */
    stage: z.enum(['heat', 'semi', 'final', 'round']),
    name: z.string().max(32),
    seats: z.array(seatCode).max(4),
    state: z.enum(['waiting', 'doors', 'live', 'done']),
    doorsAt: ms.optional(),
    bellAt: ms.optional(),
    through: z.array(seatCode).max(2).optional(),
    rounds: z.array(round),
  })
  .strict();

export const drum = z
  .object({
    roundMin: z.number().int().min(1).max(120),
    breakMin: z.number().int().min(0).max(60),
    preshowMin: z.number().int().min(0).max(60),
    /** The Venues partner when play is canvas. */
    venue: z.string().max(32).nullable().optional(),
    /** A 16-player show split over two days. */
    daySplit: z.boolean().optional(),
  })
  .strict();

export const timing = z.object({ mode: z.enum(['now', 'at']), at: ms.optional() }).strict();
/** Where the room is held. Absent means Online: never a default city. */
export const place = z.object({ venue: z.string().max(40).optional(), city: z.string().max(40).optional() }).strict();

export const roomState = z.enum(['draft', 'doors', 'live', 'break', 'ended', 'closed']);
/** How strict a contest is, chosen by the host. Easy: no time rule. Hard: in each round a trader must have a trade open for at
 *  least HARD_OPEN_PCT of the time (counted after the round's first two minutes); a trader under it is out of the ranking:
 *  listed below everyone with no place, never goes through, never wins. */
export const roomMode = z.enum(['easy', 'hard']);
export type RoomMode = z.infer<typeof roomMode>;
export const HARD_OPEN_PCT = 75;
/** a room with no mode (every room made before modes existed) is Easy */
export const modeOf = (r: { mode?: RoomMode | undefined }): RoomMode => r.mode ?? 'easy';
export const room = z
  .object({
    id: roomId,
    name: displayName,
    play,
    /** The host's IANA time zone: a pass prints the room's times in it, labelled. */
    tz: z.string().max(64).optional(),
    /** true when the host takes seat C-01 and counts as one of the field. */
    hostPlays: z.boolean().optional(),
    /** Easy or Hard (see roomMode); absent: Easy. Fixed once the doors open. */
    mode: roomMode.optional(),
    size: fieldSize,
    drum,
    timing,
    place: place.optional(),
    /** where the room came from when the server made it for people (a callout, a solo session): its settings are what
     *  was agreed there, and the host cannot change them. A room made on New contest has none. */
    origin: z
      /* quick: a duel anyone starts without an account (practice: never scored) · bout: a Callout bout (its id) */
      .object({
        kind: z.enum(['callout', 'solo', 'quick', 'bout']),
        id: z.string().max(40).optional(),
        /** a bout's coin stake for each player (0 solo), set when the room is made */
        stake: z.number().int().optional(),
      })
      .strict()
      .optional(),
    /** while the lobby after the show is open: until when (ms). The show has ended and its result is final; the call (voice and
     *  video) stays open so everyone can talk until the host ends it, or this time passes. Absent once it is closed. */
    lobbyUntil: ms.optional(),
    /** true when the host chose to list this show publicly (on the upcoming list and its own page). Only a show with a set
     *  time can be listed. A callout's room is listed by being a callout. */
    listed: z.boolean().optional(),
    /** true when the host chose to broadcast this battle: a live public stream on the watch page and a server recording.
     *  Off unless chosen (absent is off), and only someone an admin let broadcast may choose it. Fixed once the doors open. */
    broadcast: z.boolean().optional(),
    /** the sponsor: its name on the opening title ("Presented by …"), its logo there too, and its website on the watch
     *  page. The logo is one this server keeps (`/v1/logos/…`), never another site's picture. */
    sponsor: z
      .object({ name: z.string().max(40), logo: z.string().max(300).optional(), url: z.string().max(200).optional() })
      .strict()
      .nullable()
      .optional(),
    host: edId,
    /** draft → doors (Go live) → live (bell) ⇄ break → ended; closed when it ends before the bell. */
    state: roomState,
    createdAt: ms,
    doorsAt: ms.optional(),
    bellAt: ms.optional(),
    endedAt: ms.optional(),
    /** stopped before its last bell, and by what (a bout is then cancelled, and its public result has no winner) */
    stoppedBy: z.enum(['admin', 'halt', 'fault', 'host']).optional(),
    /** when the next bell rings on its own: the 15 s countdown after the host rings at the doors, or the end of a
     *  break (heats follow the schedule, as in V7). Absent: nothing is counting down. */
    nextBellAt: ms.nullable().optional(),
    /** Any simulated seat, feed or pot. Paper rooms are always sim. */
    sim: z.boolean().optional(),
    seats: z.array(seat).max(17),
    passes: z.array(pass).max(64),
    heats: z.array(heat),
    links: z
      .object({ watch: z.string().regex(/^\/w\/rm_[0-9a-z]{10,32}$/, 'a watch link carries the id and nothing else') })
      .strict()
      .optional(),
  })
  .strict();

const EVENT_TYPE =
  /^(room\.(created|claimed|doors|countdown|offair|bell|break|ended|closed)|desk\.snapshot|seat\.(joined|ready|live|hold|out|through|left|media)|heat\.(doors|bell|done)|round\.(start|hold|end)|order\.(placed|cancelled|rejected)|fill\.(paper|verified|unverified)|pass\.(sent|opened|accepted|joined|ready|revoked|mailed|admitted|sentback|kept)|venue\.(fill|trading)|pot\.settled|sponsor\.paid)$/;

/** One entry in the room's append-only, hash-chained ledger. hash = SHA-256(prev|seq|at|type|room|JSON(data)). */
export const ledgerEvent = z
  .object({
    seq: z.number().int().min(1),
    at: ms,
    type: z.string().regex(EVENT_TYPE),
    room: z.string().max(64),
    /** Simulated. Every Paper event is sim. */
    sim: z.boolean(),
    paper: z.boolean(),
    data: z.record(z.unknown()),
    prev: chainHashHex,
    hash: chainHashHex,
  })
  .strict()
  .refine((e) => !e.paper || e.sim, { message: 'a Paper event is simulated', path: ['sim'] })
  .refine((e) => e.type !== 'fill.paper' || (e.paper && e.sim), { message: 'a Paper fill is paper and simulated' });

export type RoomId = z.infer<typeof roomId>;
export type Pass = z.infer<typeof pass>;
export type Seat = z.infer<typeof seat>;
export type Round = z.infer<typeof round>;
export type Heat = z.infer<typeof heat>;
export type Drum = z.infer<typeof drum>;
export type Room = z.infer<typeof room>;
export type RoomState = z.infer<typeof roomState>;
export type PassStatus = z.infer<typeof passStatus>;
export type MailStatus = z.infer<typeof mailStatus>;
export type LedgerEvent = z.infer<typeof ledgerEvent>;
export type Play = z.infer<typeof play>;
