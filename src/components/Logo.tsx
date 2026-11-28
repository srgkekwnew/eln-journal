import { FlaskConical } from 'lucide-react';
import { cn } from '@/lib/utils';

interface Props {
  onClick?: () => void;
  className?: string;
}

/**
 * Логотип LabProb: иконка колбы и название.
 * С обработчиком становится кнопкой возврата на главную; без него — статичным
 * брендингом экрана входа.
 */
export default function Logo({ onClick, className }: Props) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={onClick ? 'На главную' : undefined}
      aria-label={onClick ? 'LabProb — на главную' : 'LabProb'}
      className={cn(
        'group inline-flex cursor-pointer items-center gap-2.5 rounded-md text-left outline-none transition-colors',
        'focus-visible:ring-2 focus-visible:ring-primary/20',
        className,
      )}
    >
      <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-primary-soft text-primary transition-colors group-hover:bg-primary-soft-strong">
        <FlaskConical className="size-5" aria-hidden="true" />
      </span>
      <span className="font-sans text-[20px] leading-none font-semibold tracking-tight text-foreground transition-colors group-hover:text-primary">
        LabProb
      </span>
    </button>
  );
}
