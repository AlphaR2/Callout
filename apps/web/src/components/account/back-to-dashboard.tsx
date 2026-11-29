'use client';
// A plain way back: signed in, to You (/you); a guest with no account, to the main page. On every page a person reaches
// before the console (the contest pages, a pass, a callout), so nobody has to hunt for the logo to leave.
import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { useMeQuery } from '@/store/api';

export function BackToDashboard({
  variant = 'secondary',
  compact = false,
  className,
  label: named,
}: {
  /** what it says when signed in (a bout says "Back to You") */
  label?: string;
  variant?: 'secondary' | 'outline' | 'ghost';
  /** in a tight header: only the arrow on a phone, the word from a small screen up */
  compact?: boolean;
  className?: string;
}) {
  const me = useMeQuery();
  const label = me.data ? (named ?? 'Dashboard') : 'Main page';
  return (
    <Button asChild size="sm" variant={variant} {...(className ? { className } : {})}>
      <Link href={me.data ? '/you' : '/'} aria-label={label}>
        <ArrowLeft className="size-4" aria-hidden />
        <span className={compact ? 'hidden sm:inline' : undefined}>{label}</span>
      </Link>
    </Button>
  );
}
