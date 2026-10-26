// LiveKit Egress: the broadcast, composed on LiveKit's servers. A RoomComposite egress loads our stage page
// (apps/web /stage/[room], given the stage capability) as its template, records what it draws with every camera and
// screen in the room, and sends it to the outputs: RTMP (YouTube, Twitch: the key the host pastes), HLS on R2 (the watch
// page plays it) and an MP4 on R2 (the recording). The host's laptop uploads nothing.
import {
  EgressClient,
  EncodedFileOutput,
  EncodedFileType,
  S3Upload,
  SegmentedFileOutput,
  StreamOutput,
  StreamProtocol,
} from 'livekit-server-sdk';
import { withTimeout } from '../../core/retry';
import { egressEncodingOptions, encodingFrom, type EncodingSettings } from './encoding';
import type { LivekitSettings } from './livekit';
import type { StorageService } from '../storage/r2';

export interface EgressStart {
  roomId: string;
  /** the stage page, with our stage capability; LiveKit adds its own url and token to it */
  templateUrl: string;
  rtmp: string[];
  hls: boolean;
  mp4: boolean;
}
export interface EgressStarted {
  egressId: string;
  /** where the outputs go in the bucket */
  hls: { playlist: string; live: string } | null;
  mp4: string | null;
}
export interface EgressService {
  ready: boolean;
  start(o: EgressStart): Promise<EgressStarted>;
  stop(egressId: string): Promise<void>;
  /** what LiveKit says this egress is doing now (null when it cannot be read): the broadcast's truth when a webhook is late */
  info?(egressId: string): Promise<{
    status: 'starting' | 'active' | 'ending' | 'complete' | 'failed';
    error: string | null;
    files: Array<{ key: string; size: number; durationMs: number; startedAt: number; endedAt: number | null }>;
  } | null>;
}
/* LiveKit's EgressStatus: starting, active, ending, complete, failed, aborted, limit reached */
const STATUS = ['starting', 'active', 'ending', 'complete', 'failed', 'failed', 'complete'] as const;

/** LiveKit's server SDK takes no abort signal: every call is bounded here instead (a hung connection must not hold a job) */
const CALL_MS = 15_000;

export function egressService(env: LivekitSettings & EncodingSettings, storage: StorageService): EgressService {
  const enc = encodingFrom(env);
  const ready = !!(env.LIVEKIT_URL && env.LIVEKIT_API_KEY && env.LIVEKIT_API_SECRET);
  const client = () =>
    new EgressClient(env.LIVEKIT_URL!.replace(/^ws/, 'http'), env.LIVEKIT_API_KEY, env.LIVEKIT_API_SECRET);
  return {
    ready,
    async start(o) {
      const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\..*/, '');
      const s3 = () => new S3Upload(storage.upload!);
      const base = `live/${o.roomId}/${stamp}`;
      const hls = o.hls ? { playlist: `${base}/index.m3u8`, live: `${base}/live.m3u8` } : null;
      const mp4 = o.mp4 ? `recordings/${o.roomId}/${stamp}.mp4` : null;
      const info = await withTimeout(
        client().startRoomCompositeEgress(
          o.roomId,
          {
            ...(o.rtmp.length ? { stream: new StreamOutput({ protocol: StreamProtocol.RTMP, urls: o.rtmp }) } : {}),
            ...(hls
              ? {
                  segments: new SegmentedFileOutput({
                    filenamePrefix: `${base}/seg`,
                    playlistName: 'index.m3u8',
                    livePlaylistName: 'live.m3u8',
                    segmentDuration: enc.segmentSec,
                    output: { case: 's3', value: s3() },
                  }),
                }
              : {}),
            ...(mp4
              ? {
                  file: new EncodedFileOutput({
                    fileType: EncodedFileType.MP4,
                    filepath: mp4,
                    output: { case: 's3', value: s3() },
                  }),
                }
              : {}),
          },
          { customBaseUrl: o.templateUrl, encodingOptions: egressEncodingOptions(enc) },
        ),
        CALL_MS,
        'starting the egress',
      );
      return { egressId: info.egressId, hls, mp4 };
    },
    async stop(egressId) {
      await withTimeout(client().stopEgress(egressId), CALL_MS, 'stopping the egress');
    },
    async info(egressId) {
      try {
        const [e] = await withTimeout(client().listEgress({ egressId }), CALL_MS, 'reading the egress');
        return e
          ? {
              status: STATUS[e.status] ?? 'starting',
              error: e.error || null,
              files: e.fileResults.map((f) => ({
                key: f.filename,
                size: Number(f.size),
                durationMs: Number(f.duration / 1_000_000n),
                startedAt: Number(f.startedAt / 1_000_000n),
                endedAt: Number(f.endedAt / 1_000_000n) || null,
              })),
            }
          : null;
      } catch {
        return null;
      }
    },
  };
}
