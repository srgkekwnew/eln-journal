import { describe, expect, it } from 'vitest';
import { createExperiment } from './factory';
import { hasErrors, isValidDate, validateExperiment } from './validation';

function validExperiment() {
  const experiment = createExperiment();
  experiment.title = 'Синтез аспирина';
  experiment.date = '2026-11-10';
  return experiment;
}

describe('isValidDate', () => {
  it('принимает корректную дату', () => {
    expect(isValidDate('2026-11-10')).toBe(true);
  });

  it('отклоняет неверный формат и несуществующие даты', () => {
    expect(isValidDate('10.11.2026')).toBe(false);
    expect(isValidDate('2026-02-31')).toBe(false);
    expect(isValidDate('')).toBe(false);
  });
});

describe('validateExperiment', () => {
  it('не находит ошибок в корректной записи', () => {
    expect(hasErrors(validateExperiment(validExperiment()))).toBe(false);
  });

  it('требует название', () => {
    const experiment = validExperiment();
    experiment.title = '   ';
    expect(validateExperiment(experiment).title).toBe('Укажите название эксперимента');
  });

  it('требует корректную дату', () => {
    const experiment = validExperiment();
    experiment.date = '2026/11/10';
    expect(validateExperiment(experiment).date).toBe('Дата должна быть в формате ГГГГ-ММ-ДД');
  });

  it('проверяет температуру', () => {
    const experiment = validExperiment();
    experiment.temperatureC = -300;
    expect(validateExperiment(experiment).temperature).toBe(
      'Температура не может быть ниже абсолютного нуля',
    );
  });

  it('проверяет массу и молярную массу реагента', () => {
    const experiment = validExperiment();
    const reagent = experiment.reagents[0];
    reagent.mass = -5;
    reagent.molarMass = 0;

    const errors = validateExperiment(experiment);
    expect(errors[`reagent.${reagent.id}.mass`]).toBe('Масса не может быть отрицательной');
    expect(errors[`reagent.${reagent.id}.molarMass`]).toBe('Молярная масса должна быть больше нуля');
  });

  it('требует хотя бы один реагент', () => {
    const experiment = validExperiment();
    experiment.reagents = [];
    expect(validateExperiment(experiment).reagents).toBe('Добавьте хотя бы один реагент');
  });
});

describe('проверка выхода', () => {
  function withYield(actualYield: number) {
    const experiment = validExperiment();
    const reagent = experiment.reagents[0];
    reagent.mass = 1;
    reagent.molarMass = 100; // n = 0.01 моль
    experiment.reagents = [reagent];
    experiment.product = {
      formula: 'C9H8O4',
      cas: '',
      pubchemCid: null,
      molarMass: 100, // теоретический выход 1 г
      actualYield,
      actualYieldUnit: 'g',
      productAttachments: [],
    };
    return experiment;
  }

  it('считает ошибкой выход больше 100 %', () => {
    const errors = validateExperiment(withYield(2));
    expect(errors.yield).toBe('Выход не может превышать 100% (проверьте массы)');
  });

  it('считает ошибкой выход чуть больше 100 %', () => {
    const errors = validateExperiment(withYield(1.001));
    expect(errors.yield).toBe('Выход не может превышать 100% (проверьте массы)');
  });

  it('не считает ошибкой ровно 100 %', () => {
    expect(validateExperiment(withYield(1)).yield).toBeUndefined();
  });

  it('не считает ошибкой выход меньше 100 %', () => {
    expect(validateExperiment(withYield(0.75)).yield).toBeUndefined();
  });
});
