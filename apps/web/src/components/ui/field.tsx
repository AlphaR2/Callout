import { Label } from 'radix-ui';
import { forwardRef, useId, type InputHTMLAttributes, type ReactNode, type TextareaHTMLAttributes } from 'react';
import { cn } from '@/lib/cn';

export const inputClass =
  'h-12 w-full rounded-xl border border-ink-700 bg-ink-900 px-4 text-[16px] text-paper placeholder:text-ink-500 ' +
  'transition-colors duration-150 hover:border-ink-500 focus:border-ink-300 focus:outline-none ' +
  'aria-[invalid=true]:border-short disabled:opacity-60';

interface FieldShellProps {
  label: ReactNode;
  /** a short aside after the label, e.g. "optional" */
  aside?: ReactNode;
  hint?: ReactNode;
  error?: ReactNode;
  id: string;
  children: ReactNode;
  className?: string;
}
/** A label above, the control, then a hint or an error (announced). */
export function FieldShell({ label, aside, hint, error, id, children, className }: FieldShellProps) {
  return (
    <div className={cn('flex flex-col gap-2', className)}>
      <Label.Root htmlFor={id} className="flex items-baseline gap-2">
        <span className="ed-label-mono text-ink-300">{label}</span>
        {aside && <span className="font-mono text-[12px] text-ink-500">{aside}</span>}
      </Label.Root>
      {children}
      {error ? (
        <p id={id + '-msg'} role="alert" className="text-[14px] text-short">
          {error}
        </p>
      ) : hint ? (
        <p id={id + '-msg'} className="text-[14px] text-ink-500">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

type TextFieldProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'id'> & {
  label: ReactNode;
  aside?: ReactNode;
  hint?: ReactNode;
  error?: ReactNode;
  fieldClassName?: string;
};
export const TextField = forwardRef<HTMLInputElement, TextFieldProps>(function TextField(
  { label, aside, hint, error, className, fieldClassName, ...rest },
  ref,
) {
  const id = useId();
  return (
    <FieldShell id={id} label={label} aside={aside} hint={hint} error={error} className={fieldClassName}>
      <input
        ref={ref}
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={hint || error ? id + '-msg' : undefined}
        className={cn(inputClass, className)}
        {...rest}
      />
    </FieldShell>
  );
});

type TextAreaFieldProps = Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, 'id'> & {
  label: ReactNode;
  aside?: ReactNode;
  hint?: ReactNode;
  error?: ReactNode;
};
export function TextAreaField({ label, aside, hint, error, className, ...rest }: TextAreaFieldProps) {
  const id = useId();
  return (
    <FieldShell id={id} label={label} aside={aside} hint={hint} error={error}>
      <textarea
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={hint || error ? id + '-msg' : undefined}
        className={cn(inputClass, 'h-auto min-h-24 resize-y py-3', className)}
        {...rest}
      />
    </FieldShell>
  );
}
