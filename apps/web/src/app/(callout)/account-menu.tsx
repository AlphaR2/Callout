'use client';
// EarnDuel's account menu in Callout (decided 27 Nov 2026), in the founder's style: your picture, name and email, then
// Your profile, Predictions (Panta), Settings and Sign out. On wide layouts your picture sits at the foot of his side
// rail and opens it; on the phone, your picture at the top of You opens it (lib/callout/me.ts `onAccountMenu`).
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { initials } from '@/callout/core/calls';
import { openSettings } from '@/callout/core/you';
import { useBus, useUI } from '@/callout/react/hooks';
import { SEAMS } from '@/callout/seams';
import { Icon } from '@/callout/ui/Icon';
import { onAccountMenu } from '@/lib/callout/me';

function Face({ size }: { size: number }) {
  const me = SEAMS.me;
  return (
    <span className="co-acct-face" style={{ width: size, height: size }}>
      {me?.photo ? (
        // eslint-disable-next-line @next/next/no-img-element -- our own avatar, already 256 px (profiles.ts)
        <img src={me.photo} alt="" />
      ) : (
        initials(me?.name || 'You')
      )}
    </span>
  );
}

export function AccountMenu() {
  const ui = useUI();
  useBus('you');
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => onAccountMenu(() => setOpen(true)), []);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    const onDown = (e: PointerEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('pointerdown', onDown);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('pointerdown', onDown);
    };
  }, [open]);
  const me = SEAMS.me;
  if (!me) return null;
  const wide = ui.mode !== 's';
  const close = () => setOpen(false);
  return (
    <div className={'callout co-acct' + (wide ? ' wide' : ' phone')} ref={box}>
      {wide ? (
        <button
          className="co-acct-btn"
          aria-label="Your account"
          aria-expanded={open}
          onClick={() => setOpen((x) => !x)}
        >
          <Face size={40} />
        </button>
      ) : null}
      {open ? (
        <div className="co-acct-menu" role="menu">
          <div className="co-acct-head">
            <Face size={44} />
            <span>
              <b>{me.name || '@' + (me.handle ?? '')}</b>
              <small>{me.email}</small>
            </span>
          </div>
          <div className="co-acct-sep" />
          {me.handle ? (
            <Link role="menuitem" className="co-acct-item" href={`/u/${me.handle}`} onClick={close}>
              <Icon name="you" size={18} />
              Your profile
            </Link>
          ) : null}
          <Link role="menuitem" className="co-acct-item" href="/predict" onClick={close}>
            <Icon name="predict" size={18} />
            Predictions
          </Link>
          <button
            role="menuitem"
            className="co-acct-item"
            onClick={() => {
              close();
              openSettings();
            }}
          >
            <Icon name="gear" size={18} />
            Settings
          </button>
          <div className="co-acct-sep" />
          <button role="menuitem" className="co-acct-item" onClick={() => void me.signOut()}>
            <Icon name="back" size={18} />
            Sign out
          </button>
        </div>
      ) : null}
    </div>
  );
}
