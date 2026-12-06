'use client';
// V7's HUD band (#pdHud #v2band, ed-producer.js paintBand): the whole room while the stage is on program, the seat's
// own book while a seat is. Every number is the standings channel's: realised P&L (what ranks), open, fills, and the
// open notional (AT RISK). A seat's chart is never shown here (R270): only its numbers, as V7's band did.
import { Monitor } from 'lucide-react';
import { HARD_OPEN_PCT, modeOf, type BookRow, type Room, type StandingRow } from '@earnduel/contract';
import { initials, signed, toneOf, usd } from './model';

/** `m`: one of the four numbers a phone's strip keeps (the rest stay on a computer) */
function Cell({ k, v, cls, m }: { k: string; v: string; cls?: string; m?: boolean }) {
  return (
    <span data-m={m ? '1' : undefined}>
      {k}
      <b className={cls}>{v}</b>
    </span>
  );
}

export function Hud({
  room,
  rows,
  book,
  onAir,
  watching,
}: {
  room: Room;
  rows: StandingRow[];
  book: BookRow[];
  onAir: string | null;
  /** people with the watch page open */
  watching?: number | undefined;
}) {
  const seat = onAir ? rows.find((r) => r.seat === onAir) : undefined;
  const b = (code: string) => book.find((x) => x.seat === code);
  if (seat) {
    const bk = b(seat.seat);
    /* what the seat has realised, over what it has open: open P&L is shown in its own cell and is not added in here */
    const ret = bk?.risk ? seat.net / bk.risk : null;
    return (
      <div className="pd-hud" aria-label={`On program: ${seat.name}`}>
        <span className="who">
          <i>{initials(seat.name)}</i>
          <span>
            {seat.name.split(/\s+/)[0]!.toUpperCase()}
            <em>#{seat.rank}</em>
          </span>
        </span>
        <Cell k="BALANCE" v={bk ? usd(bk.equity) : '—'} m />
        <Cell k="OPEN" v={bk?.positions ? `${bk.positions} · ${signed(seat.open)}` : '—'} cls={toneOf(seat.open)} m />
        <Cell k="P&L" v={seat.fills ? signed(seat.net) : '—'} cls={toneOf(seat.net)} m />
        <Cell k="FILLS" v={String(seat.fills)} />
        <Cell k="AT RISK" v={bk ? usd(bk.risk) : '—'} m />
        <Cell k="REALISED / RISK" v={ret != null ? `${(ret * 100).toFixed(1)}%` : '—'} cls={ret ? toneOf(ret) : ''} />
        {modeOf(room) === 'hard' && (
          <Cell
            k={`OPEN TIME · NEED ${HARD_OPEN_PCT}%`}
            v={bk?.openPct != null ? `${Math.round(bk.openPct)}%` : '—'}
            cls={bk?.openPct != null ? toneOf(bk.openPct - HARD_OPEN_PCT) : ''}
          />
        )}
      </div>
    );
  }
  const net = rows.reduce((a, r) => a + r.net, 0);
  const open = book.reduce((a, r) => a + r.positions, 0);
  const fills = rows.reduce((a, r) => a + r.fills, 0);
  const known = book.length > 0;
  const risk = book.reduce((a, r) => a + r.risk, 0);
  const alive = rows.length ? rows.filter((r) => !r.out).length : 0;
  const trading = room.state === 'live' || room.state === 'break' || room.state === 'ended';
  return (
    <div className="pd-hud" aria-label="The room">
      <span className="who">
        <i>
          <Monitor className="size-3.5" aria-hidden />
        </i>
        <span>STAGE</span>
      </span>
      {/* the trading numbers once there is trading to count (from the bell); before it they would only be dashes */}
      {trading && (
        <>
          <Cell k="ROOM P&L" v={fills ? signed(net) : '—'} cls={toneOf(net)} m />
          <Cell k="OPEN" v={open ? String(open) : '—'} m />
          <Cell k="FILLS" v={String(fills)} />
          <Cell k="AT RISK" v={known ? usd(risk) : '—'} m />
        </>
      )}
      <Cell k="SEATS IN" v={`${alive} / ${room.size}`} m={!trading} />
      <Cell k="WATCHING" v={watching != null ? String(watching) : '—'} m />
    </div>
  );
}
