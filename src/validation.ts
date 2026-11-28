import { summarizeYield } from './calculations';
import { MAX_REAGENTS } from './factory';
import type { Experiment } from './types';

/** Ошибки полей: ключ — путь к полю ('title', 'reagent.<id>.mass'). */
export type ValidationErrors = Record<string, string>;

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function isValidDate(value: string): boolean {
  if (!DATE_RE.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return false;
  return parsed.toISOString().slice(0, 10) === value;
}

export function validateExperiment(experiment: Experiment): ValidationErrors {
  const errors: ValidationErrors = {};

  const title = experiment.title.trim();
  if (title.length === 0) {
    errors.title = 'Укажите название эксперимента';
  } else if (title.length > 200) {
    errors.title = 'Название не должно быть длиннее 200 символов';
  }

  if (experiment.date.length === 0) {
    errors.date = 'Укажите дату эксперимента';
  } else if (!isValidDate(experiment.date)) {
    errors.date = 'Дата должна быть в формате ГГГГ-ММ-ДД';
  }

  if (experiment.temperatureC !== null) {
    if (!Number.isFinite(experiment.temperatureC)) {
      errors.temperature = 'Температура должна быть числом';
    } else if (experiment.temperatureC < -273.15) {
      errors.temperature = 'Температура не может быть ниже абсолютного нуля';
    } else if (experiment.temperatureC > 3000) {
      errors.temperature = 'Температура выглядит нереалистично (больше 3000 °C)';
    }
  }

  if (experiment.reagents.length === 0) {
    errors.reagents = 'Добавьте хотя бы один реагент';
  } else if (experiment.reagents.length > MAX_REAGENTS) {
    errors.reagents = `Не больше ${MAX_REAGENTS} реагентов в одной записи`;
  }

  for (const reagent of experiment.reagents) {
    const prefix = `reagent.${reagent.id}`;

    if (reagent.formula.trim().length > 100) {
      errors[`${prefix}.formula`] = 'Формула не должна быть длиннее 100 символов';
    }

    if (reagent.mass !== null) {
      if (!Number.isFinite(reagent.mass)) {
        errors[`${prefix}.mass`] = 'Масса должна быть числом';
      } else if (reagent.mass < 0) {
        errors[`${prefix}.mass`] = 'Масса не может быть отрицательной';
      }
    }

    if (reagent.molarMass !== null) {
      if (!Number.isFinite(reagent.molarMass)) {
        errors[`${prefix}.molarMass`] = 'Молярная масса должна быть числом';
      } else if (reagent.molarMass <= 0) {
        errors[`${prefix}.molarMass`] = 'Молярная масса должна быть больше нуля';
      }
    }

    if (reagent.equivalents !== null) {
      if (!Number.isFinite(reagent.equivalents)) {
        errors[`${prefix}.equivalents`] = 'Эквивалент должен быть числом';
      } else if (reagent.equivalents <= 0) {
        errors[`${prefix}.equivalents`] = 'Эквивалент должен быть больше нуля';
      }
    }
  }

  const product = experiment.product;
  if (product) {
    if (product.molarMass !== null) {
      if (!Number.isFinite(product.molarMass)) {
        errors['product.molarMass'] = 'Молярная масса должна быть числом';
      } else if (product.molarMass <= 0) {
        errors['product.molarMass'] = 'Молярная масса должна быть больше нуля';
      }
    }

    if (product.actualYield !== null) {
      if (!Number.isFinite(product.actualYield)) {
        errors['product.actualYield'] = 'Выход должен быть числом';
      } else if (product.actualYield < 0) {
        errors['product.actualYield'] = 'Выход не может быть отрицательным';
      }
    }
  }

  const { percent } = summarizeYield(experiment.reagents, experiment.product);
  if (percent !== null && percent > 100) {
    errors.yield = 'Выход не может превышать 100% (проверьте массы)';
  }

  return errors;
}

export function hasErrors(errors: ValidationErrors): boolean {
  return Object.keys(errors).length > 0;
}
