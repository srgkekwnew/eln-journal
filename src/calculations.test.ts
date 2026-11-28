import { describe, expect, it } from 'vitest';
import {
  findLimitingReagent,
  formatAmount,
  formatGrams,
  formatPercent,
  massToGrams,
  molarAmount,
  summarizeYield,
  theoreticalYield,
  yieldPercent,
} from './calculations';
import type { MassUnit, Product, Reagent } from './types';

function sample(mass: number | null, massUnit: MassUnit, molarMass: number | null) {
  return { mass, massUnit, molarMass };
}

function reagent(overrides: Partial<Reagent> = {}): Reagent {
  return {
    id: 'r',
    formula: '',
    cas: '',
    pubchemCid: null,
    mass: null,
    massUnit: 'g',
    molarMass: null,
    density: null,
    volume: null,
    volumeUnit: 'ml',
    concentration: null,
    concentrationUnit: 'mol/l',
    equivalents: null,
    isBase: false,
    isCatalyst: false,
    ...overrides,
  };
}

function product(overrides: Partial<Product> = {}): Product {
  return {
    formula: 'C9H8O4',
    cas: '',
    pubchemCid: null,
    molarMass: 180.16,
    actualYield: null,
    actualYieldUnit: 'g',
    productAttachments: [],
    ...overrides,
  };
}

describe('massToGrams', () => {
  it('оставляет граммы без изменений', () => {
    expect(massToGrams(2.5, 'g')).toBe(2.5);
  });

  it('переводит миллиграммы в граммы', () => {
    expect(massToGrams(250, 'mg')).toBeCloseTo(0.25, 10);
  });

  it('переводит килограммы в граммы', () => {
    expect(massToGrams(0.5, 'kg')).toBe(500);
  });
});

describe('molarAmount', () => {
  it('считает n = m / M', () => {
    expect(molarAmount(sample(1.8, 'g', 180.16))).toBeCloseTo(0.00999, 5);
  });

  it('учитывает единицы массы', () => {
    expect(molarAmount(sample(180.16, 'mg', 180.16))).toBeCloseTo(0.001, 6);
  });

  it('возвращает null, если нет массы или молярной массы', () => {
    expect(molarAmount(sample(null, 'g', 180.16))).toBeNull();
    expect(molarAmount(sample(1.8, 'g', null))).toBeNull();
  });

  it('возвращает null для нулевых и отрицательных значений', () => {
    expect(molarAmount(sample(0, 'g', 180.16))).toBeNull();
    expect(molarAmount(sample(1.8, 'g', 0))).toBeNull();
    expect(molarAmount(sample(-1, 'g', 180.16))).toBeNull();
  });

  it('возвращает null для NaN', () => {
    expect(molarAmount(sample(Number.NaN, 'g', 180.16))).toBeNull();
  });
});

describe('findLimitingReagent', () => {
  it('выбирает реагент с наименьшим эквивалентом', () => {
    const a = reagent({ id: 'a', mass: 5, molarMass: 100, equivalents: 1 });
    const b = reagent({ id: 'b', mass: 6, molarMass: 100, equivalents: 1.05 });

    expect(findLimitingReagent([a, b])?.id).toBe('a');
  });

  it('без эквивалентов берёт минимальное количество вещества', () => {
    const a = reagent({ id: 'a', mass: 5, molarMass: 100 });
    const b = reagent({ id: 'b', mass: 6, molarMass: 100 });

    expect(findLimitingReagent([a, b])?.id).toBe('a');
  });

  it('игнорирует катализатор даже с малым эквивалентом', () => {
    const a = reagent({ id: 'a', mass: 5, molarMass: 100, equivalents: 1 });
    const cat = reagent({ id: 'cat', mass: 0.1, molarMass: 106, equivalents: 0.01, isCatalyst: true });

    expect(findLimitingReagent([a, cat])?.id).toBe('a');
  });

  it('возвращает null, если все реагенты — катализаторы', () => {
    const cat = reagent({ id: 'cat', mass: 1, molarMass: 100, isCatalyst: true });
    expect(findLimitingReagent([cat])).toBeNull();
  });

  it('возвращает null, если нет данных для расчёта', () => {
    expect(findLimitingReagent([reagent()])).toBeNull();
  });
});

describe('yield', () => {
  it('считает теоретический выход по лимитирующему реагенту', () => {
    const limiting = reagent({ mass: 5, molarMass: 100 }); // n = 0.05
    expect(theoreticalYield(limiting, product({ molarMass: 180.16 }))).toBeCloseTo(9.008, 3);
  });

  it('считает процент выхода', () => {
    expect(yieldPercent(9.008, product({ actualYield: 7.5 }))).toBeCloseTo(83.26, 1);
  });

  it('переводит практический выход из миллиграммов', () => {
    expect(yieldPercent(1, product({ actualYield: 500, actualYieldUnit: 'mg' }))).toBeCloseTo(50, 6);
  });

  it('возвращает null без молярной массы продукта', () => {
    const limiting = reagent({ mass: 5, molarMass: 100 });
    expect(theoreticalYield(limiting, product({ molarMass: null }))).toBeNull();
    expect(yieldPercent(null, product({ actualYield: 1 }))).toBeNull();
  });

  it('возвращает null, если практический выход не введён', () => {
    expect(yieldPercent(9.008, product({ actualYield: null }))).toBeNull();
  });

  it('собирает сводку по выходу', () => {
    const summary = summarizeYield(
      [
        reagent({ id: 'a', mass: 5, molarMass: 100, equivalents: 1 }),
        reagent({ id: 'b', mass: 6, molarMass: 100, equivalents: 1.05 }),
      ],
      product({ actualYield: 7.5 }),
    );

    expect(summary.limiting?.id).toBe('a');
    expect(summary.theoreticalG).toBeCloseTo(9.008, 3);
    expect(summary.percent).toBeCloseTo(83.26, 1);
  });
});

describe('formatAmount', () => {
  it('выводит четыре знака после запятой', () => {
    expect(formatAmount(0.00999)).toBe('0.0100');
  });

  it('выводит прочерк для пустого значения', () => {
    expect(formatAmount(null)).toBe('—');
  });
});

describe('formatGrams и formatPercent', () => {
  it('форматирует граммы и проценты', () => {
    expect(formatGrams(9.0084)).toBe('9.008');
    expect(formatPercent(83.264)).toBe('83.3');
  });

  it('выводит прочерк для пустых значений', () => {
    expect(formatGrams(null)).toBe('—');
    expect(formatPercent(null)).toBe('—');
  });
});
