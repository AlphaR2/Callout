'use client';
// The admin area's calls: always to this site's own /api/admin proxy (the operator's token lives in an httpOnly cookie the
// proxy attaches; the page never sees it). A 401 means the session ended: the page signs out.
import { ApiFailure } from './api';
import { adminSession } from './admin-session';

export async function adminFetch<T>(path: string, init: { method?: 'GET' | 'POST'; body?: unknown } = {}): Promise<T> {
  let r: Response;
  try {
    r = await fetch(`/api/admin/${path}`, {
      method: init.method ?? 'GET',
      headers: init.body !== undefined ? { 'content-type': 'application/json' } : {},
      ...(init.body !== undefined ? { body: JSON.stringify(init.body) } : {}),
      cache: 'no-store',
    });
  } catch {
    throw new ApiFailure(0, 'offline', 'The server could not be reached.');
  }
  const body = (await r.json().catch(() => null)) as (T & { error?: { code?: string; message?: string } }) | null;
  if (r.status === 401) adminSession.clear();
  if (!r.ok)
    throw new ApiFailure(
      r.status,
      body?.error?.code ?? 'error',
      body?.error?.message ?? `The server answered ${r.status}.`,
    );
  return body as T;
}

/** an export: fetched through the same proxy and handed to the browser as a file. Says how many rows it holds, and whether
 *  the server's cap cut it short. */
export async function adminDownload(path: string): Promise<{ rows: number; capped: boolean }> {
  let r: Response;
  try {
    r = await fetch(`/api/admin/${path}`, { cache: 'no-store' });
  } catch {
    throw new ApiFailure(0, 'offline', 'The server could not be reached.');
  }
  if (r.status === 401) adminSession.clear();
  if (!r.ok) {
    const body = (await r.json().catch(() => null)) as { error?: { code?: string; message?: string } } | null;
    throw new ApiFailure(
      r.status,
      body?.error?.code ?? 'error',
      body?.error?.message ?? `The server answered ${r.status}.`,
    );
  }
  const url = URL.createObjectURL(await r.blob());
  const a = document.createElement('a');
  a.href = url;
  a.download = /filename="([^"]+)"/.exec(r.headers.get('content-disposition') ?? '')?.[1] ?? 'export.csv';
  a.click();
  /* the browser reads the file after the click returns */
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
  return { rows: Number(r.headers.get('x-ed-rows') ?? 0), capped: r.headers.get('x-ed-capped') === '1' };
}
