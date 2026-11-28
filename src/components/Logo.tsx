import { cn } from '@/lib/utils';

interface Props {
  onClick?: () => void;
  className?: string;
}

/**
 * Логотип LabProb: фирменный знак (колба в малиновом круге) и название.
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
      <img
        src={`${import.meta.env.BASE_URL}logo.svg`}
        alt=""
        width={36}
        height={36}
        draggable={false}
        className="size-9 shrink-0 transition-transform duration-200 group-hover:scale-[1.04]"
      />
      <span className="font-sans text-[20px] leading-none font-semibold tracking-tight text-foreground transition-colors group-hover:text-primary">
        LabProb
      </span>
    </button>
  );
}
