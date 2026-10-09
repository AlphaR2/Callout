'use client';
// One line about the video connection, shown in place (never a toast per retry: a connection that cannot form retries
// many times a minute, and each retry used to become a "Video problem" toast).
import { useConnectionQualityIndicator, useConnectionState, useLocalParticipant } from '@livekit/components-react';
import { ConnectionQuality, ConnectionState } from 'livekit-client';
import { cn } from '@/lib/cn';

/** errors that are part of normal use, not problems: switching the camera off while it was still being published */
export function benignVideoError(e: Error) {
  return /Cancelled publication|unpublish|UnexpectedConnectionState|Client initiated disconnect/i.test(
    `${e.name} ${e.message}`,
  );
}

/** The guest's own uplink, as LiveKit measures it (packet loss and round trip): nothing when it is fine; a line when
 *  it is poor, because a weak line shows up to everyone as a frozen or blocky picture and the guest cannot see it. */
function UplinkQuality({ className }: { className?: string }) {
  const { localParticipant } = useLocalParticipant();
  const { quality } = useConnectionQualityIndicator({ participant: localParticipant });
  if (quality !== ConnectionQuality.Poor && quality !== ConnectionQuality.Lost) return null;
  return (
    <p role="status" className={cn('rounded-lg bg-short/10 px-2.5 py-1.5 text-[12px] text-short', className)}>
      {quality === ConnectionQuality.Lost
        ? 'Your connection to the video dropped out.'
        : 'Your connection is weak, so your picture may freeze for the audience. Switching your camera off keeps trading smooth.'}
    </p>
  );
}

/** Inside a LiveKitRoom: a line about the uplink while connected and weak; a short line while connecting, reconnecting
 *  or failing. */
export function VideoStatus({ failed, className }: { failed: string | null; className?: string }) {
  const state = useConnectionState();
  if (state === ConnectionState.Connected) return <UplinkQuality {...(className ? { className } : {})} />;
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
