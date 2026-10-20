'use client';
// A plain way back: signed in, to the dashboard (/home); a guest with no account, to the main page. On every page a person reaches
// before the console (the contest pages, a pass, a callout), so nobody has to hunt for the logo to leave.
import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { useMeQuery } from '@/store/api';

export function BackToDashboard({
  variant = 'secondary',
  compact = false,
  className,
}: {
  variant?: 'secondary' | 'outline' | 'ghost';
  /** in a tight header: only the arrow on a phone, the word from a small screen up */
  compact?: boolean;
  className?: string;
}) {
  const me = useMeQuery();
  const label = me.data ? 'Dashboard' : 'Main page';
  return (
    <Button asChild size="sm" variant={variant} {...(className ? { className } : {})}>
      <Link href={me.data ? '/home' : '/'} aria-label={label}>
        <ArrowLeft className="size-4" aria-hidden />
        <span className={compact ? 'hidden sm:inline' : undefined}>{label}</span>
      </Link>
    </Button>
  );
}
