'use client';
// One line about the video connection, shown in place (never a toast per retry: a connection that cannot form retries
// many times a minute, and each retry used to become a "Video problem" toast).
import { useConnectionState } from '@livekit/components-react';
import { ConnectionState } from 'livekit-client';
import { cn } from '@/lib/cn';

/** errors that are part of normal use, not problems: switching the camera off while it was still being published */
export function benignVideoError(e: Error) {
  return /Cancelled publication|unpublish|UnexpectedConnectionState|Client initiated disconnect/i.test(
    `${e.name} ${e.message}`,
  );
}

/** Inside a LiveKitRoom: nothing while connected; a short line while connecting, reconnecting or failing. */
export function VideoStatus({ failed, className }: { failed: string | null; className?: string }) {
  const state = useConnectionState();
  if (state === ConnectionState.Connected) return null;
  const text =
    state === ConnectionState.Reconnecting || state === ConnectionState.SignalReconnecting
      ? 'Video reconnecting…'
      : state === ConnectionState.Connecting
        ? 'Connecting video…'
        : failed
          ? 'Video could not connect. It keeps trying; trading and the show are not affected.'
          : 'Video is off.';
  return (
    <p
      role="status"
      className={cn(
        'rounded-lg px-2.5 py-1.5 text-[12px]',
        failed && state === ConnectionState.Disconnected ? 'bg-short/10 text-short' : 'bg-ink-800 text-ink-300',
        className,
      )}
    >
      {text}
    </p>
  );
}
