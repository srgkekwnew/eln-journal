import { summarizeYield } from './calculations';
import type { Experiment, Status } from './types';

export const STATUS_LABELS: Record<Status, string> = {
  draft: 'Черновик',
  in_progress: 'В работе',
  done: 'Завершён',
};

export interface StatusDatum {
  status: Status;
  label: string;
  value: number;
}

/** Распределение экспериментов по статусам (для круговой диаграммы). */
export function statusDistribution(experiments: readonly Experiment[]): StatusDatum[] {
  const order: Status[] = ['draft', 'in_progress', 'done'];
  const counts: Record<Status, number> = { draft: 0, in_progress: 0, done: 0 };

  for (const experiment of experiments) {
    counts[experiment.status] += 1;
  }

  return order.map((status) => ({
    status,
    label: STATUS_LABELS[status],
    value: counts[status],
  }));
}

export interface YieldDatum {
  id: string;
  label: string;
  title: string;
  percent: number;
}

const BAR_LABEL_LENGTH = 12;

function shorten(value: string): string {
  return value.length > BAR_LABEL_LENGTH ? `${value.slice(0, BAR_LABEL_LENGTH - 1)}…` : value;
}

/**
 * Выход последних завершённых экспериментов (для столбчатой диаграммы).
 * Берём только записи со статусом «Завершён» и рассчитанным процентом,
 * сортируем по времени изменения, оставляем последние `limit` и разворачиваем
 * в хронологическом порядке — слева старые, справа новые.
 */
export function recentYields(experiments: readonly Experiment[], limit = 5): YieldDatum[] {
  return experiments
    .map((experiment) => ({
      experiment,
      percent: summarizeYield(experiment.reagents, experiment.product).percent,
    }))
    .filter(
      (entry): entry is { experiment: Experiment; percent: number } =>
        entry.experiment.status === 'done' &&
        entry.percent !== null &&
        Number.isFinite(entry.percent),
    )
    .sort((a, b) => b.experiment.updatedAt.localeCompare(a.experiment.updatedAt))
    .slice(0, limit)
    .reverse()
    .map(({ experiment, percent }) => ({
      id: experiment.id,
      label: shorten(experiment.title.trim() || 'Без названия'),
      title: experiment.title.trim() || 'Без названия',
      percent: Number(percent.toFixed(1)),
    }));
}
