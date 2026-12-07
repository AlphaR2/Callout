'use client';
import { X } from 'lucide-react';
import { Dialog } from 'radix-ui';
import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

/**
 * The one sheet (V7 audit B2: four sheet styles became one). It slides in from the right on a desktop and up from the
 * bottom on a phone; it traps focus, closes on Escape and on the backdrop, and sits on the layering scale.
 */
export function Sheet({
  open,
  onOpenChange,
  title,
  kicker,
  description,
  children,
  footer,
  trigger,
  wide = false,
}: {
  open?: boolean;
  onOpenChange?: (o: boolean) => void;
  title: ReactNode;
  kicker?: ReactNode;
  description?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  trigger?: ReactNode;
  wide?: boolean;
}) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      {trigger && <Dialog.Trigger asChild>{trigger}</Dialog.Trigger>}
      <Dialog.Portal>
        <Dialog.Overlay className="ed-fade fixed inset-0 z-[var(--ed-z-sheet)] bg-ink-950/90 backdrop-blur-[6px]" />
        <Dialog.Content
          className={cn(
            'ed-sheet fixed z-[var(--ed-z-sheet)] flex flex-col border-ink-700 bg-ink-900 shadow-2xl focus:outline-none',
            'inset-x-0 bottom-0 max-h-[92dvh] rounded-t-[20px] border-t',
            'sm:inset-y-0 sm:right-0 sm:left-auto sm:max-h-none sm:rounded-none sm:border-t-0 sm:border-l',
            wide ? 'sm:w-[min(920px,100vw)]' : 'sm:w-[min(600px,100vw)]',
          )}
        >
          <div className="flex items-start justify-between gap-4 border-b border-ink-700 px-4 pt-5 pb-4 sm:px-6">
            <div className="flex min-w-0 flex-col gap-1">
              {kicker && <p className="ed-label-mono text-ink-300">{kicker}</p>}
              <Dialog.Title className="ed-heading-m text-paper">{title}</Dialog.Title>
              {description ? (
                <Dialog.Description className="text-[14px] text-ink-300">{description}</Dialog.Description>
              ) : (
                <Dialog.Description className="sr-only">
                  {typeof title === 'string' ? title : 'Details'}
                </Dialog.Description>
              )}
            </div>
            <Dialog.Close
              className="grid size-10 shrink-0 place-items-center rounded-xl border border-ink-700 text-ink-300 hover:border-ink-500 hover:text-paper"
              aria-label="Close"
            >
              <X className="size-4" aria-hidden />
            </Dialog.Close>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5 sm:px-6">{children}</div>
          {footer && (
            /* the panel's actions sit on the right, like a dialog's */
            <div className="flex flex-wrap items-center justify-end gap-2 border-t border-ink-700 px-5 py-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:px-6">
              {footer}
            </div>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

/** A centred question that needs an answer (confirmations). */
export function Modal({
  open,
  onOpenChange,
  title,
  description,
  children,
  actions,
  fullOnPhone = false,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  title: ReactNode;
  description?: ReactNode;
  children?: ReactNode;
  actions: ReactNode;
  /** on a phone the question fills the screen with no frame: header, content edge to edge, actions at the foot */
  fullOnPhone?: boolean;
}) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="ed-fade fixed inset-0 z-[var(--ed-z-modal)] bg-ink-950/90 backdrop-blur-[6px]" />
        <Dialog.Content
          className={cn(
            'ed-pop fixed top-1/2 left-1/2 z-[var(--ed-z-modal)] flex max-h-[90dvh] w-[min(780px,calc(100vw-32px))] -translate-x-1/2 -translate-y-1/2 flex-col gap-4 overflow-y-auto rounded-card border border-ink-700 bg-ink-900 p-5 sm:p-8 shadow-2xl focus:outline-none',
            fullOnPhone &&
              'max-sm:top-0 max-sm:left-0 max-sm:h-dvh max-sm:max-h-none max-sm:w-full max-sm:translate-x-0 max-sm:translate-y-0 max-sm:gap-0 max-sm:rounded-none max-sm:border-0 max-sm:p-0',
          )}
        >
          <Dialog.Title className={cn('ed-heading-m text-paper', fullOnPhone && 'max-sm:px-4 max-sm:pt-5')}>
            {title}
          </Dialog.Title>
          {description ? (
            <Dialog.Description
              className={cn(
                'text-[15px] leading-relaxed text-ink-300',
                fullOnPhone && 'max-sm:px-4 max-sm:pt-1 max-sm:pb-4',
              )}
            >
              {description}
            </Dialog.Description>
          ) : (
            <Dialog.Description className="sr-only">{typeof title === 'string' ? title : 'Confirm'}</Dialog.Description>
          )}
          {children}
          <div
            className={cn(
              'sticky -bottom-4 -mx-4 -mb-4 mt-2 flex flex-col-reverse gap-2 border-t border-ink-700 bg-ink-900 px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] sm:-bottom-6 sm:-mx-6 sm:-mb-6 sm:px-6 sm:pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:flex-row sm:justify-end',
              fullOnPhone && 'max-sm:bottom-0 max-sm:mx-0 max-sm:mb-0 max-sm:mt-auto max-sm:border-t-0 max-sm:pt-2',
            )}
          >
            {actions}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
