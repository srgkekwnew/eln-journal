import { createContext, useContext, useState, type ComponentProps } from 'react';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { X } from 'lucide-react';
import { cn } from '@/lib/utils';

export const DialogTrigger = DialogPrimitive.Trigger;
export const DialogClose = DialogPrimitive.Close;

const DialogOpenContext = createContext(false);

type DialogProps = ComponentProps<typeof DialogPrimitive.Root>;

/**
 * Обёртка Radix Dialog, которая сообщает содержимому, открыто ли окно:
 * это нужно AnimatePresence, чтобы проиграть exit-анимацию перед размонтированием.
 */
export function Dialog({ open: openProp, defaultOpen = false, onOpenChange, ...props }: DialogProps) {
  const [uncontrolledOpen, setUncontrolledOpen] = useState(defaultOpen);
  const open = openProp ?? uncontrolledOpen;

  function handleOpenChange(next: boolean) {
    if (openProp === undefined) setUncontrolledOpen(next);
    onOpenChange?.(next);
  }

  return (
    <DialogOpenContext.Provider value={open}>
      <DialogPrimitive.Root open={open} onOpenChange={handleOpenChange} {...props} />
    </DialogOpenContext.Provider>
  );
}

/**
 * Всплывающий слой: единственная разрешённая тень (`shadow-float` из DESIGN.md),
 * затемнённая подложка и плавное появление fade + zoom. Анимация общая для всех
 * модальных окон приложения.
 */
export function DialogContent({
  className,
  children,
  ...props
}: ComponentProps<typeof DialogPrimitive.Content>) {
  const open = useContext(DialogOpenContext);
  const reduceMotion = useReducedMotion();
  const contentDuration = reduceMotion ? 0 : 0.18;
  const overlayDuration = reduceMotion ? 0 : 0.16;
  const hiddenScale = reduceMotion ? 1 : 0.96;

  return (
    <DialogPrimitive.Portal forceMount>
      <AnimatePresence>
        {open && (
          <DialogPrimitive.Overlay asChild forceMount key="overlay">
            <motion.div
              className="fixed inset-0 z-50 bg-foreground/30 dark:bg-black/65"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: overlayDuration }}
            />
          </DialogPrimitive.Overlay>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {open && (
          <DialogPrimitive.Content asChild forceMount key="content" {...props}>
            <motion.div
              className={cn(
                'fixed top-1/2 left-1/2 z-50 max-h-[calc(100dvh-2rem)] w-[min(92vw,460px)] overflow-y-auto rounded-xl border border-border bg-card p-5 shadow-float',
                className,
              )}
              initial={{ opacity: 0, scale: hiddenScale, x: '-50%', y: '-50%' }}
              animate={{ opacity: 1, scale: 1, x: '-50%', y: '-50%' }}
              exit={{ opacity: 0, scale: hiddenScale, x: '-50%', y: '-50%' }}
              transition={{ duration: contentDuration, ease: 'easeOut' }}
            >
              {children}
              <DialogPrimitive.Close
                aria-label="Закрыть"
                className="absolute top-3 right-3 cursor-pointer rounded-sm p-1 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-primary/20"
              >
                <X className="size-4" />
              </DialogPrimitive.Close>
            </motion.div>
          </DialogPrimitive.Content>
        )}
      </AnimatePresence>
    </DialogPrimitive.Portal>
  );
}

export function DialogHeader({ className, ...props }: ComponentProps<'div'>) {
  return <div className={cn('flex flex-col gap-1 pr-8', className)} {...props} />;
}

export function DialogFooter({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div className={cn('mt-4 flex flex-wrap items-center justify-end gap-2', className)} {...props} />
  );
}

export function DialogTitle({ className, ...props }: ComponentProps<typeof DialogPrimitive.Title>) {
  return (
    <DialogPrimitive.Title
      className={cn('text-[15px] leading-snug font-semibold', className)}
      {...props}
    />
  );
}

export function DialogDescription({
  className,
  ...props
}: ComponentProps<typeof DialogPrimitive.Description>) {
  return (
    <DialogPrimitive.Description
      className={cn('text-[12px] leading-snug text-muted-foreground', className)}
      {...props}
    />
  );
}
