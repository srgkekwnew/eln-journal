import { describe, expect, it } from 'vitest';
import { createExperiment } from './factory';
import { filterExperiments, matchesQuery } from './search';
import type { Experiment } from './types';

function experiment(title: string, overrides: Partial<Experiment> = {}): Experiment {
  const created = createExperiment();
  return { ...created, title, ...overrides };
}

describe('matchesQuery', () => {
  it('находит по названию без учёта регистра', () => {
    expect(matchesQuery(experiment('Синтез аспирина'), 'АСПИРИН')).toBe(true);
  });

  it('находит по наблюдениям и выводу', () => {
    const item = experiment('Опыт', { observations: 'Выпал белый осадок', conclusion: 'Выход 80%' });
    expect(matchesQuery(item, 'осадок')).toBe(true);
    expect(matchesQuery(item, '80%')).toBe(true);
  });

  it('находит по формуле реагента', () => {
    const item = experiment('Опыт');
    item.reagents[0].formula = 'C9H8O4';
    expect(matchesQuery(item, 'c9h8')).toBe(true);
  });

  it('пустой запрос совпадает со всем', () => {
    expect(matchesQuery(experiment('Любой'), '   ')).toBe(true);
  });
});

describe('filterExperiments', () => {
  it('фильтрует по статусу', () => {
    const list = [
      experiment('Черновик', { status: 'draft' }),
      experiment('В работе', { status: 'in_progress' }),
    ];

    expect(filterExperiments(list, '', 'in_progress')).toHaveLength(1);
    expect(filterExperiments(list, '', 'done')).toHaveLength(0);
    expect(filterExperiments(list, '', 'all')).toHaveLength(2);
  });

  it('сортирует по времени изменения, свежие сверху', () => {
    const old = experiment('Старая', { updatedAt: '2026-01-01T10:00:00.000Z' });
    const fresh = experiment('Новая', { updatedAt: '2026-06-01T10:00:00.000Z' });

    expect(filterExperiments([old, fresh], '', 'all').map((item) => item.title)).toEqual([
      'Новая',
      'Старая',
    ]);
  });
});
