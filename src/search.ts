import type { Experiment, StatusFilter } from './types';

function normalize(value: string): string {
  return value.toLowerCase();
}

/** Поиск по названию, ходу эксперимента, выводу, растворителю, атмосфере и формулам реагентов. */
export function matchesQuery(experiment: Experiment, query: string): boolean {
  const needle = normalize(query.trim());
  if (needle.length === 0) return true;

  const haystack = [
    experiment.title,
    experiment.observations,
    experiment.conclusion,
    experiment.solvent,
    experiment.atmosphere,
    ...experiment.reagents.map((reagent) => reagent.formula),
  ];

  return haystack.some((field) => normalize(field).includes(needle));
}

/** Фильтр по статусу + поиск + сортировка по времени изменения (свежие сверху). */
export function filterExperiments(
  experiments: readonly Experiment[],
  query: string,
  status: StatusFilter,
): Experiment[] {
  return experiments
    .filter((experiment) => status === 'all' || experiment.status === status)
    .filter((experiment) => matchesQuery(experiment, query))
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}
