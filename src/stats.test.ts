import { describe, expect, it } from 'vitest';
import { recentYields, statusDistribution } from './stats';
import type { Experiment, Status } from './types';
import { createExperiment } from './factory';

function makeExperiment(
  id: string,
  title: string,
  status: Status,
  updatedAt: string,
  yieldPercent: number | null,
): Experiment {
  const experiment = createExperiment();
  experiment.id = id;
  experiment.title = title;
  experiment.status = status;
  experiment.updatedAt = updatedAt;

  if (yieldPercent !== null) {
    const reagent = experiment.reagents[0];
    reagent.mass = 1;
    reagent.molarMass = 100; // n = 0.01
    experiment.reagents = [reagent];
    experiment.product = {
      formula: 'X',
      cas: '',
      pubchemCid: null,
      molarMass: 100, // теоретический выход 1 г
      actualYield: yieldPercent / 100,
      actualYieldUnit: 'g',
      productAttachments: [],
    };
  }

  return experiment;
}

describe('statusDistribution', () => {
  it('считает записи по статусам', () => {
    const distribution = statusDistribution([
      makeExperiment('1', 'A', 'draft', '2026-11-01T10:00:00.000Z', null),
      makeExperiment('2', 'B', 'done', '2026-11-02T10:00:00.000Z', null),
      makeExperiment('3', 'C', 'done', '2026-11-03T10:00:00.000Z', null),
      makeExperiment('4', 'D', 'in_progress', '2026-11-04T10:00:00.000Z', null),
    ]);

    expect(distribution.map((item) => [item.label, item.value])).toEqual([
      ['Черновик', 1],
      ['В работе', 1],
      ['Завершён', 2],
    ]);
  });

  it('возвращает нули для пустого списка', () => {
    expect(statusDistribution([]).every((item) => item.value === 0)).toBe(true);
  });
});

describe('recentYields', () => {
  it('берёт только завершённые с рассчитанным выходом', () => {
    const yields = recentYields([
      makeExperiment('1', 'Черновик с выходом', 'draft', '2026-11-01T10:00:00.000Z', 50),
      makeExperiment('2', 'Без продукта', 'done', '2026-11-02T10:00:00.000Z', null),
      makeExperiment('3', 'Завершённый', 'done', '2026-11-03T10:00:00.000Z', 80),
    ]);

    expect(yields).toHaveLength(1);
    expect(yields[0].percent).toBe(80);
  });

  it('оставляет последние пять и сортирует по времени', () => {
    const experiments = Array.from({ length: 7 }, (_, index) =>
      makeExperiment(
        String(index),
        `Опыт ${index + 1}`,
        'done',
        `2026-11-0${index + 1}T10:00:00.000Z`,
        10 * (index + 1),
      ),
    );

    const yields = recentYields(experiments);

    expect(yields).toHaveLength(5);
    expect(yields.map((item) => item.percent)).toEqual([30, 40, 50, 60, 70]);
  });

  it('сокращает длинные названия', () => {
    const [datum] = recentYields([
      makeExperiment('1', 'Очень длинное название эксперимента', 'done', '2026-11-01T10:00:00.000Z', 42),
    ]);

    expect(datum.label.length).toBeLessThanOrEqual(14);
    expect(datum.label.endsWith('…')).toBe(true);
  });

  it('округляет процент до одного знака', () => {
    const [datum] = recentYields([
      makeExperiment('1', 'Опыт', 'done', '2026-11-01T10:00:00.000Z', 83.264),
    ]);

    expect(datum.percent).toBe(83.3);
  });
});
