'use client';
// "Have a pass or watch link?": a guest who lands on a page of ours with their link gets to their seat or the show.
import { ArrowRight } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { inputClass } from '@/components/ui/field';
import { cn } from '@/lib/cn';
import { routeForLink } from '@/lib/links';

export function OpenLinkForm({ className, size = 'lg' }: { className?: string; size?: 'md' | 'lg' }) {
  const router = useRouter();
  const [v, setV] = useState('');
  const [err, setErr] = useState<string | null>(null);
  return (
    <div className={cn('flex w-full flex-col gap-2', className)}>
      <form
        className="flex flex-col gap-2 sm:flex-row"
        onSubmit={(e) => {
          e.preventDefault();
          const to = routeForLink(v);
          if (!to) return setErr('That is not a pass or watch link. A pass link has “/pass/”; a watch link has “/w/”.');
          router.push(to);
        }}
      >
        <input
          aria-label="A pass or watch link"
          aria-invalid={err ? true : undefined}
          placeholder="Paste your pass or watch link"
          className={inputClass}
          value={v}
          onChange={(e) => {
            setV(e.target.value);
            setErr(null);
          }}
        />
        <Button type="submit" size={size}>
          Open <ArrowRight className="size-4" aria-hidden />
        </Button>
      </form>
      {err && (
        <p role="alert" className="text-[14px] text-short">
          {err}
        </p>
      )}
    </div>
  );
}
