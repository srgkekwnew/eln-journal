import { useMemo, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { ChevronLeft, ChevronRight, FlaskConical } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { formatDate } from '../format';
import { cn } from '@/lib/utils';
import type { Experiment } from '../types';
import SharedBadge from './SharedBadge';
import StatusBadge from './StatusBadge';
import Statistics from './Statistics';

const PAGE_SIZE = 6;

interface Props {
  experiments: Experiment[];
  onOpen: (id: string) => void;
}

function excerptOf(experiment: Experiment): string {
  return (experiment.observations || experiment.conclusion).trim();
}

export default function Dashboard({ experiments, onOpen }: Props) {
  const [page, setPage] = useState(0);
  const reduceMotion = useReducedMotion();

  const listVariants = {
    hidden: { opacity: 0 },
    show: {
      opacity: 1,
      transition: {
        staggerChildren: reduceMotion ? 0 : 0.045,
        delayChildren: reduceMotion ? 0 : 0.03,
      },
    },
    exit: { opacity: 0, transition: { duration: reduceMotion ? 0 : 0.1 } },
  };

  const cardVariants = {
    hidden: { opacity: 0, y: reduceMotion ? 0 : 8 },
    show: {
      opacity: 1,
      y: 0,
      transition: { duration: reduceMotion ? 0 : 0.22, ease: 'easeOut' as const },
    },
    exit: {
      opacity: 0,
      y: reduceMotion ? 0 : -4,
      transition: { duration: reduceMotion ? 0 : 0.08 },
    },
  };

  const sorted = useMemo(
    () => [...experiments].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
    [experiments],
  );

  if (sorted.length === 0) {
    return (
      <section
        className="flex min-h-[360px] flex-col items-center justify-center gap-2 rounded-lg border border-border bg-card px-6 py-12 text-center"
        aria-label="Обзор экспериментов"
      >
        <span className="mb-1 flex size-12 items-center justify-center rounded-full bg-primary-soft text-primary">
          <FlaskConical className="size-6" aria-hidden="true" />
        </span>
        <p className="text-[15px] font-semibold">У вас пока нет экспериментов</p>
        <p className="max-w-sm text-[13px] text-muted-foreground">
          Нажмите «+ Новый опыт» слева, чтобы начать.
        </p>
      </section>
    );
  }

  const totalPages = Math.max(1, Math.ceil(sorted.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages - 1);
  const start = currentPage * PAGE_SIZE;
  const visible = sorted.slice(start, start + PAGE_SIZE);

  const goTo = (next: number) => {
    setPage(Math.max(0, Math.min(totalPages - 1, next)));
  };

  return (
    <section className="flex flex-col gap-4" aria-label="Обзор экспериментов">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h2 className="text-[18px] leading-snug font-semibold">Обзор экспериментов</h2>
          <p className="mt-0.5 text-[13px] text-muted-foreground">
            Недавно изменённые — сверху. Всего записей: {sorted.length}.
          </p>
        </div>
        <span className="text-xs tabular-nums text-muted-foreground">
          Страница {currentPage + 1} из {totalPages}
        </span>
      </div>

      <Statistics experiments={sorted} />

      <AnimatePresence mode="wait">
        <motion.div
          key={currentPage}
          initial="hidden"
          animate="show"
          exit="exit"
          variants={listVariants}
          className="grid gap-3 sm:grid-cols-2"
        >
          {visible.map((experiment) => {
            const excerpt = excerptOf(experiment);
            return (
              <motion.button
                key={experiment.id}
                variants={cardVariants}
                type="button"
                className="flex h-full cursor-pointer flex-col gap-2 rounded-lg border border-border bg-card p-4 text-left transition-colors hover:border-primary hover:bg-primary-soft/40 focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/20"
                onClick={() => onOpen(experiment.id)}
              >
                <span className="flex items-start justify-between gap-2">
                  <span className="text-[15px] font-semibold break-words">
                    {experiment.title.trim() || 'Без названия'}
                  </span>
                  <span className="flex shrink-0 flex-wrap items-center justify-end gap-1">
                    {experiment.isShared && <SharedBadge experiment={experiment} />}
                    <StatusBadge status={experiment.status} />
                  </span>
                </span>

                <span className="text-xs tabular-nums text-muted-foreground">
                  {formatDate(experiment.date)} · реагентов: {experiment.reagents.length}
                </span>

                <span className="line-clamp-3 text-[13px] text-subtle-foreground">
                  {excerpt || 'Ход эксперимента пока не заполнен.'}
                </span>
              </motion.button>
            );
          })}
        </motion.div>
      </AnimatePresence>

      {totalPages > 1 && (
        <nav
          className="flex flex-wrap items-center justify-center gap-1.5 border-t border-divider pt-4"
          aria-label="Пагинация обзора"
        >
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={currentPage === 0}
            onClick={() => goTo(currentPage - 1)}
          >
            <ChevronLeft />
            Назад
          </Button>

          {Array.from({ length: totalPages }, (_, index) => (
            <Button
              key={index}
              type="button"
              size="icon-sm"
              variant={index === currentPage ? 'soft' : 'ghost'}
              className={cn('tabular-nums', index === currentPage && 'font-semibold')}
              aria-current={index === currentPage ? 'page' : undefined}
              aria-label={`Страница ${index + 1}`}
              onClick={() => goTo(index)}
            >
              {index + 1}
            </Button>
          ))}

          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={currentPage === totalPages - 1}
            onClick={() => goTo(currentPage + 1)}
          >
            Вперёд
            <ChevronRight />
          </Button>
        </nav>
      )}
    </section>
  );
}
