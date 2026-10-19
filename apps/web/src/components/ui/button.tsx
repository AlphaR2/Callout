import { Slot } from 'radix-ui';
import { forwardRef, type ButtonHTMLAttributes } from 'react';
import { cn } from '@/lib/cn';

type Variant = 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger' | 'long' | 'short' | 'signal';
type Size = 'sm' | 'md' | 'lg';

const VARIANT: Record<Variant, string> = {
  primary:
    'bg-volt text-ink-950 hover:brightness-105 active:brightness-95 disabled:bg-volt/40 disabled:text-ink-950/70',
  secondary: 'border border-ink-700 bg-ink-900 text-paper hover:border-ink-500 hover:bg-ink-800 disabled:text-ink-500',
  outline: 'border border-volt text-volt hover:bg-volt/10 disabled:border-ink-700 disabled:text-ink-500',
  ghost: 'text-ink-300 hover:bg-ink-800 hover:text-paper disabled:text-ink-500',
  signal: 'border border-signal/60 text-signal hover:bg-signal/10 disabled:border-ink-700 disabled:text-ink-500',
  danger: 'border border-short/60 text-short hover:bg-short/10 disabled:border-ink-700 disabled:text-ink-500',
  long: 'bg-long text-ink-950 hover:brightness-105 disabled:bg-long/40',
  short: 'bg-short text-paper hover:brightness-105 disabled:bg-short/40',
};
const SIZE: Record<Size, string> = {
  sm: 'h-9 gap-1.5 rounded-lg px-3 text-[14px]',
  md: 'h-11 gap-2 rounded-xl px-4 text-[15px]',
  lg: 'h-14 gap-2.5 rounded-xl px-6 text-[17px]',
};

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
  /** shows a spinner, keeps the width, and announces busy */
  loading?: boolean;
  /** render the child (e.g. a Link) with the button's look */
  asChild?: boolean;
  block?: boolean;
}
// main button
/** The one button. Primary is set as volt and there is at most one per view. */
export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  {
    variant = 'secondary',
    size = 'md',
    loading = false,
    asChild = false,
    block = false,
    className,
    children,
    disabled,
    type,
    ...rest
  },
  ref,
) {
  const Comp = asChild ? Slot.Root : 'button';
  return (
    <Comp
      ref={ref}
      type={asChild ? undefined : (type ?? 'button')}
      disabled={asChild ? undefined : disabled || loading}
      aria-busy={loading || undefined}
      className={cn(
        'relative inline-flex shrink-0 select-none items-center justify-center font-semibold whitespace-nowrap',
        'transition-[background-color,border-color,filter,color] duration-150 ease-standard disabled:cursor-not-allowed',
        VARIANT[variant],
        SIZE[size],
        block && 'w-full',
        className,
      )}
      {...rest}
    >
      {loading ? (
        <>
          <span className="invisible inline-flex items-center gap-2">{children}</span>
          <span className="absolute inset-0 grid place-items-center" aria-hidden>
            <span className="size-4 animate-spin rounded-full border-2 border-current border-r-transparent" />
          </span>
        </>
      ) : (
        children
      )}
    </Comp>
  );
});
