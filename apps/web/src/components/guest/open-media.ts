// Opening the seat check's camera and mic, and saying what went wrong when they do not open. Asking for both at once fails
// outright when either is missing or busy, so a guest with a mic and no webcam (or a camera another app holds) is asked for
// each on its own and keeps the one that works. Pure apart from the getUserMedia handed in, so it is tested without a browser.

export type MediaProblem =
  /** the guest (or the site's setting) said no */
  | 'blocked'
  /** the computer's own privacy settings keep the browser from the devices (macOS, Windows) */
  | 'system'
  /** another app or tab holds the device */
  | 'busy'
  /** no camera and no microphone */
  | 'none'
  /** this browser cannot use them on this page (an app's built-in browser, a page not on https) */
  | 'unsupported'
  /** anything else: the browser's own words are shown */
  | 'other';

type Gum = (c: MediaStreamConstraints) => Promise<MediaStream>;

const nameOf = (e: unknown) => (e as { name?: string } | null)?.name ?? '';
const notThere = (e: unknown) => ['NotFoundError', 'OverconstrainedError', 'DevicesNotFoundError'].includes(nameOf(e));
const held = (e: unknown) => ['NotReadableError', 'TrackStartError', 'AbortError'].includes(nameOf(e));

/** what to tell the guest about a failure */
export function problemOf(e: unknown): MediaProblem {
  const name = nameOf(e);
  const msg = String((e as { message?: string } | null)?.message ?? '').toLowerCase();
  if (name === 'NotAllowedError' || name === 'PermissionDeniedError')
    return msg.includes('system') ? 'system' : 'blocked';
  if (name === 'SecurityError') return 'unsupported';
  if (held(e)) return 'busy';
  if (notThere(e)) return 'none';
  return 'other';
}

const BEST_VIDEO = { width: { ideal: 1280 }, height: { ideal: 720 } };

export async function openMedia(
  gum: Gum | undefined,
  want: { cam: string | null; mic: string | null },
): Promise<{ stream: MediaStream } | { problem: MediaProblem; detail: string }> {
  if (!gum) return { problem: 'unsupported', detail: 'no mediaDevices' };
  const fail = (e: unknown) => ({ problem: problemOf(e), detail: nameOf(e) || String(e) });
  const video = want.cam ? { deviceId: { exact: want.cam } } : BEST_VIDEO;
  const audio = want.mic ? { deviceId: { exact: want.mic } } : true;
  let first: unknown;
  try {
    return { stream: await gum({ video, audio }) };
  } catch (e) {
    first = e;
  }
  /* a remembered device that is gone (unplugged, or its id changed): the browser's own choice instead */
  if ((want.cam || want.mic) && notThere(first))
    try {
      return { stream: await gum({ video: BEST_VIDEO, audio: true }) };
    } catch (e) {
      first = e;
    }
  /* one of the two is missing or held by another app: each on its own, keeping what opens */
  if (!notThere(first) && !held(first)) return fail(first);
  const cam = await gum({ video: BEST_VIDEO }).catch(() => null);
  const mic = await gum({ audio: true }).catch(() => null);
  if (cam && mic) {
    mic.getAudioTracks().forEach((t) => cam.addTrack(t));
    return { stream: cam };
  }
  if (cam || mic) return { stream: (cam ?? mic)! };
  return fail(first);
}
