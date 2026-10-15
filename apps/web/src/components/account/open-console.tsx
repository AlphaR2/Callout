'use client';
// A button that opens the host console of a room this person hosts. The console needs the room's host token on this device;
// the server hands it back with the person's rooms (`GET /v1/me/rooms`), so it works on any device they sign in on.
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { useHost } from '@/lib/host';
import { useMyRoomsQuery } from '@/store/api';

export function OpenConsole({ roomId, title, body }: { roomId: string; title: string; body?: string }) {
  const router = useRouter();
  const rooms = useMyRoomsQuery();
  const remember = useHost((s) => s.remember);
  const mine = rooms.data?.find((r) => r.id === roomId);
  return (
    <div className="flex flex-col gap-2 rounded-card border border-signal/40 bg-signal/[0.05] p-5">
      <p className="font-semibold">{title}</p>
      <p className="text-[14px] text-ink-300">
        {body ?? 'Open the console to let people in, open the doors and ring the bell.'}
      </p>
      <div>
        <Button
          variant="primary"
          size="lg"
          disabled={!mine?.hostToken}
          onClick={() => {
            if (mine?.hostToken)
              remember({
                id: mine.id,
                name: mine.name,
                token: mine.hostToken,
                play: mine.play,
                size: mine.size,
                createdAt: mine.at,
              });
            router.push(`/host/${roomId}`);
          }}
        >
          Open the console
        </Button>
      </div>
    </div>
  );
}
