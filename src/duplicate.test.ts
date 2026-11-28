import { describe, expect, it } from 'vitest';
import { duplicateExperiment } from './duplicate';
import { createExperiment } from './factory';

const OWNER_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';

function sample() {
  const experiment = createExperiment();
  experiment.id = 'old-id';
  experiment.title = 'Синтез аспирина';
  experiment.status = 'done';
  experiment.date = '2026-01-01';
  experiment.reagents[0].formula = 'C9H8O4';
  experiment.product = {
    formula: 'C9H8O4',
    cas: '50-78-2',
    pubchemCid: 2244,
    molarMass: 180.16,
    actualYield: 1.2,
    actualYieldUnit: 'g',
    productAttachments: [
      {
        id: 'spectrum-old',
        name: 'nmr.pdf',
        mime: 'application/pdf',
        size: 2048,
        addedAt: '2026-01-01T10:00:00.000Z',
      },
    ],
  };
  return experiment;
}

describe('duplicateExperiment', () => {
  it('создаёт копию с новым id и префиксом в названии', () => {
    const source = sample();
    const copy = duplicateExperiment(source, OWNER_ID);

    expect(copy.id).not.toBe(source.id);
    expect(copy.title).toBe('Копия: Синтез аспирина');
  });

  it('ставит статус «Черновик» и сегодняшнюю дату', () => {
    const copy = duplicateExperiment(sample(), OWNER_ID);
    const today = new Date();
    const local = new Date(today.getTime() - today.getTimezoneOffset() * 60_000)
      .toISOString()
      .slice(0, 10);

    expect(copy.status).toBe('draft');
    expect(copy.date).toBe(local);
  });

  it('копирует реагенты с новыми id и продукт', () => {
    const source = sample();
    const copy = duplicateExperiment(source, OWNER_ID);

    expect(copy.reagents).toHaveLength(source.reagents.length);
    expect(copy.reagents[0].id).not.toBe(source.reagents[0].id);
    expect(copy.reagents[0].formula).toBe('C9H8O4');
    expect(copy.product?.molarMass).toBe(180.16);
    expect(copy.product).not.toBe(source.product);
  });

  it('дублирует вложения продукта с новыми id', () => {
    const source = sample();
    const copy = duplicateExperiment(source, OWNER_ID);

    expect(copy.product?.productAttachments).toHaveLength(1);
    expect(copy.product?.productAttachments[0].id).not.toBe('spectrum-old');
    expect(copy.product?.productAttachments[0].name).toBe('nmr.pdf');
    expect(source.product?.productAttachments[0].id).toBe('spectrum-old');
  });

  it('не меняет исходную запись', () => {
    const source = sample();
    duplicateExperiment(source, OWNER_ID);

    expect(source.id).toBe('old-id');
    expect(source.status).toBe('done');
    expect(source.title).toBe('Синтез аспирина');
  });

  it('подстраховывает пустое название', () => {
    const source = sample();
    source.title = '   ';
    expect(duplicateExperiment(source, OWNER_ID).title).toBe('Копия: без названия');
  });

  it('делает копию совместной записи собственностью текущего пользователя', () => {
    const source = sample();
    source.ownerId = 'старый-владелец';
    source.isShared = true;
    source.sharedRole = 'viewer';

    const copy = duplicateExperiment(source, OWNER_ID);

    expect(copy.ownerId).toBe(OWNER_ID);
    expect(copy.isShared).toBe(false);
    expect(copy.sharedRole).toBeNull();
  });
});
