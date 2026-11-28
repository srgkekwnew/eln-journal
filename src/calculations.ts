import type { MassUnit, Product, Reagent } from './types';

/** Коэффициенты пересчёта массы в граммы. */
export const MASS_TO_GRAMS: Record<MassUnit, number> = {
  g: 1,
  mg: 0.001,
  kg: 1000,
};

export function massToGrams(mass: number, unit: MassUnit): number {
  return mass * MASS_TO_GRAMS[unit];
}

export type AmountInput = Pick<Reagent, 'mass' | 'massUnit' | 'molarMass'>;

/**
 * Количество вещества в молях: n = m / M.
 * Возвращает null, если данных недостаточно или значения некорректны.
 */
export function molarAmount(reagent: AmountInput): number | null {
  const { mass, molarMass } = reagent;
  if (mass === null || molarMass === null) return null;
  if (!Number.isFinite(mass) || !Number.isFinite(molarMass)) return null;
  if (mass <= 0 || molarMass <= 0) return null;
  return massToGrams(mass, reagent.massUnit) / molarMass;
}

/** Количество вещества для отображения: 4 знака после запятой или «—». */
export function formatAmount(value: number | null, digits = 4): string {
  if (value === null || !Number.isFinite(value)) return '—';
  return value.toFixed(digits);
}

/**
 * Лимитирующий реагент (PRD §9):
 * 1) среди не-катализаторов с введённым эквивалентом — минимальный эквивалент;
 * 2) если эквивалентов нет ни у кого — минимальное количество вещества;
 * 3) если кандидатов нет — null.
 */
export function findLimitingReagent(reagents: readonly Reagent[]): Reagent | null {
  const candidates = reagents.filter((reagent) => !reagent.isCatalyst);

  const withEquivalents = candidates.filter(
    (reagent) =>
      reagent.equivalents !== null && Number.isFinite(reagent.equivalents) && reagent.equivalents > 0,
  );

  if (withEquivalents.length > 0) {
    return withEquivalents.reduce((best, current) =>
      (current.equivalents as number) < (best.equivalents as number) ? current : best,
    );
  }

  const withAmounts = candidates
    .map((reagent) => ({ reagent, amount: molarAmount(reagent) }))
    .filter((entry): entry is { reagent: Reagent; amount: number } => entry.amount !== null);

  if (withAmounts.length === 0) return null;

  return withAmounts.reduce((best, current) => (current.amount < best.amount ? current : best)).reagent;
}

/** Теоретический выход, г: моли лимитирующего × молярная масса продукта. */
export function theoreticalYield(limiting: Reagent | null, product: Product | null): number | null {
  if (!limiting || !product) return null;
  if (product.molarMass === null || !Number.isFinite(product.molarMass) || product.molarMass <= 0) {
    return null;
  }

  const amount = molarAmount(limiting);
  if (amount === null) return null;

  return amount * product.molarMass;
}

/** Выход, %: практический / теоретический × 100. */
export function yieldPercent(theoreticalG: number | null, product: Product | null): number | null {
  if (theoreticalG === null || !Number.isFinite(theoreticalG) || theoreticalG <= 0) return null;
  if (!product || product.actualYield === null) return null;

  const actualG = massToGrams(product.actualYield, product.actualYieldUnit);
  if (!Number.isFinite(actualG) || actualG < 0) return null;

  return (actualG / theoreticalG) * 100;
}

export interface YieldSummary {
  limiting: Reagent | null;
  theoreticalG: number | null;
  percent: number | null;
}

export function summarizeYield(
  reagents: readonly Reagent[],
  product: Product | null,
): YieldSummary {
  const limiting = findLimitingReagent(reagents);
  const theoreticalG = theoreticalYield(limiting, product);
  return { limiting, theoreticalG, percent: yieldPercent(theoreticalG, product) };
}

/** Форматирование выхода в граммах: 3 знака или «—». */
export function formatGrams(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return '—';
  return value.toFixed(3);
}

/** Форматирование процента: 1 знак или «—». */
export function formatPercent(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return '—';
  return value.toFixed(1);
}
