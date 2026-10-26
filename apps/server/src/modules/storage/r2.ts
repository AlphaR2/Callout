// Cloudflare R2 (S3-compatible): where Egress writes the HLS stream and the MP4 recordings. The server never uploads
// itself (LiveKit Egress does, with the credentials it is handed per job); it only builds the public address of the live
// stream and signs short-lived download links for recordings.
import { AwsClient } from 'aws4fetch';

export interface StorageSettings {
  R2_ACCOUNT_ID?: string | undefined;
  R2_ACCESS_KEY?: string | undefined;
  R2_SECRET?: string | undefined;
  R2_BUCKET?: string | undefined;
  /** an S3-compatible endpoint other than R2 (a local MinIO for the room test); blank = R2's own. This server signs download
   *  links and checks for files with it, so it must be an address this server (and a browser) can reach. */
  R2_ENDPOINT?: string | undefined;
  /** where Egress writes, when it reaches the bucket by another address (a container: `http://host.docker.internal:9000`
   *  for the local MinIO); blank = the same as R2_ENDPOINT */
  R2_EGRESS_ENDPOINT?: string | undefined;
  /** the bucket's public address (a custom domain or r2.dev), for the watch page's HLS */
  R2_PUBLIC_URL?: string | undefined;
}

/** `f`: the fetch it checks for files with (tests hand in a stand-in) */
export function storageService(env: StorageSettings, f: typeof fetch = globalThis.fetch) {
  const ready = !!(env.R2_ACCOUNT_ID && env.R2_ACCESS_KEY && env.R2_SECRET && env.R2_BUCKET);
  const endpoint = !ready
    ? ''
    : env.R2_ENDPOINT
      ? env.R2_ENDPOINT.replace(/\/$/, '')
      : `https://${env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`;
  const egressEndpoint = ready && env.R2_EGRESS_ENDPOINT ? env.R2_EGRESS_ENDPOINT.replace(/\/$/, '') : endpoint;
  const aws = ready
    ? new AwsClient({ accessKeyId: env.R2_ACCESS_KEY!, secretAccessKey: env.R2_SECRET!, service: 's3', region: 'auto' })
    : null;
  const path = (key: string) => key.split('/').map(encodeURIComponent).join('/');
  return {
    ready,
    /** what Egress needs to write to the bucket (handed to LiveKit for one job) */
    upload: ready
      ? {
          accessKey: env.R2_ACCESS_KEY!,
          secret: env.R2_SECRET!,
          bucket: env.R2_BUCKET!,
          endpoint: egressEndpoint,
          region: 'auto',
          forcePathStyle: true,
        }
      : null,
    /** the public address of an object (the live playlist), or null when the bucket has no public address */
    publicUrl: (key: string) => (env.R2_PUBLIC_URL ? env.R2_PUBLIC_URL.replace(/\/$/, '') + '/' + path(key) : null),
    /** whether an object is in the bucket yet (the live playlist appears a few seconds after the egress is active); null when
     *  that cannot be told (no storage, or the bucket did not answer) */
    async exists(key: string): Promise<boolean | null> {
      if (!aws) return null;
      try {
        const signed = await aws.sign(new Request(`${endpoint}/${env.R2_BUCKET}/${path(key)}`, { method: 'HEAD' }));
        const r = await f(signed, { signal: AbortSignal.timeout(3000) });
        if (r.status === 404) return false;
        return r.ok ? true : null;
      } catch {
        return null;
      }
    },
    /** a download link that works for `ttlSec` seconds */
    async signedUrl(key: string, ttlSec = 3600, download?: string): Promise<string | null> {
      if (!aws) return null;
      const url = new URL(`${endpoint}/${env.R2_BUCKET}/${path(key)}`);
      url.searchParams.set('X-Amz-Expires', String(ttlSec));
      /* a name makes the browser save the file instead of playing it in the tab */
      if (download)
        url.searchParams.set(
          'response-content-disposition',
          `attachment; filename="${download.replace(/[^\w.\- ]/g, '_')}"`,
        );
      const signed = await aws.sign(new Request(url, { method: 'GET' }), { aws: { signQuery: true } });
      return signed.url;
    },
  };
}
export type StorageService = ReturnType<typeof storageService>;
