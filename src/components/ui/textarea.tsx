import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils';

export function Textarea({ className, ...props }: ComponentProps<'textarea'>) {
  return (
    <textarea
      className={cn(
        'min-h-[72px] w-full resize-y rounded-md border border-border-strong bg-card px-3 py-2 text-sm leading-relaxed text-foreground outline-none transition-[border-color,box-shadow]',
        'placeholder:text-placeholder',
        'focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/20',
        'disabled:cursor-not-allowed disabled:opacity-50',
        'aria-invalid:border-danger aria-invalid:focus-visible:ring-danger/15',
        className,
      )}
      {...props}
    />
  );
}
