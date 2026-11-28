import { describe, expect, it } from 'vitest';
import { createExperiment } from './factory';
import { STORAGE_KEY, loadExperiments, saveExperiments } from './storage';

interface FakeStorage {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
  raw: () => string | null;
}

function memoryStorage(initial: string | null = null): FakeStorage {
  let value = initial;
  return {
    getItem: (_key: string) => value,
    setItem: (_key: string, next: string) => {
      value = next;
    },
    raw: () => value,
  };
}

function throwingStorage(name: string) {
  return {
    setItem: (_key: string, _value: string) => {
      const error = new Error('storage failed');
      error.name = name;
      throw error;
    },
  };
}

describe('storage', () => {
  it('сохраняет и читает записи без потерь', () => {
    const storage = memoryStorage();
    const experiment = createExperiment();
    experiment.title = 'Синтез аспирина';

    expect(saveExperiments(storage, [experiment])).toBeNull();

    const loaded = loadExperiments(storage);
    expect(loaded.error).toBeNull();
    expect(loaded.experiments).toHaveLength(1);
    expect(loaded.experiments[0].title).toBe('Синтез аспирина');
  });

  it('возвращает пустой список для пустого хранилища', () => {
    const loaded = loadExperiments(memoryStorage());
    expect(loaded.experiments).toEqual([]);
    expect(loaded.error).toBeNull();
  });

  it('пишет данные в ключ eln.v1.experiments с версией схемы', () => {
    const storage = memoryStorage();
    saveExperiments(storage, [createExperiment()]);

    const raw = storage.raw();
    expect(raw).not.toBeNull();
    const parsed = JSON.parse(raw as string) as { version: number };
    expect(parsed.version).toBe(1);
    expect(STORAGE_KEY).toBe('eln.v1.experiments');
  });

  it('сообщает о повреждённом JSON и не падает', () => {
    const loaded = loadExperiments(memoryStorage('{ не json'));
    expect(loaded.experiments).toEqual([]);
    expect(loaded.error).toContain('повреждён');
  });

  it('сообщает о неверной структуре данных', () => {
    const loaded = loadExperiments(memoryStorage('42'));
    expect(loaded.experiments).toEqual([]);
    expect(loaded.error).not.toBeNull();
  });

  it('отбрасывает записи неизвестной структуры', () => {
    const valid = createExperiment();
    const payload = JSON.stringify({ version: 1, experiments: [valid, { id: 1 }, null] });

    const loaded = loadExperiments(memoryStorage(payload));
    expect(loaded.experiments).toHaveLength(1);
    expect(loaded.experiments[0].id).toBe(valid.id);
  });

  it('объясняет переполнение хранилища', () => {
    const message = saveExperiments(throwingStorage('QuotaExceededError'), [createExperiment()]);
    expect(message).toContain('Не хватает места');
  });

  it('сохраняет и читает вложения продукта', () => {
    const storage = memoryStorage();
    const experiment = createExperiment();
    experiment.title = 'Спектры продукта';
    experiment.product = {
      formula: 'C9H8O4',
      cas: '50-78-2',
      pubchemCid: 2244,
      molarMass: 180.16,
      actualYield: 1,
      actualYieldUnit: 'g',
      productAttachments: [
        {
          id: 'f1',
          name: 'ir.pdf',
          mime: 'application/pdf',
          size: 1024,
          addedAt: '2026-11-12T10:00:00.000Z',
        },
      ],
    };

    expect(saveExperiments(storage, [experiment])).toBeNull();

    const loaded = loadExperiments(storage);
    expect(loaded.experiments[0].product?.productAttachments).toEqual(
      experiment.product.productAttachments,
    );
  });

  it('подставляет пустой массив вложений продукта для старых записей', () => {
    const payload = JSON.stringify({
      version: 1,
      experiments: [
        {
          id: 'old',
          title: 'Старая запись',
          date: '2026-11-10',
          status: 'done',
          reagents: [],
          attachments: [],
          product: {
            formula: 'H2O',
            cas: '',
            molarMass: 18,
            actualYield: 1,
            actualYieldUnit: 'g',
          },
        },
      ],
    });

    const loaded = loadExperiments(memoryStorage(payload));
    expect(loaded.experiments[0].product?.productAttachments).toEqual([]);
  });

  it('нормализует невалидные поля вместо падения', () => {
    const payload = JSON.stringify({
      version: 1,
      experiments: [
        {
          id: 'x1',
          title: 'Опыт',
          date: '2026-11-10',
          status: 'unknown_status',
          observations: 42,
          reagents: [
            { formula: 'H2O', massUnit: 'литр', volumeUnit: 'gal', concentrationUnit: 7 },
          ],
        },
      ],
    });

    const loaded = loadExperiments(memoryStorage(payload));
    expect(loaded.error).toBeNull();
    expect(loaded.experiments).toHaveLength(1);

    const experiment = loaded.experiments[0];
    expect(experiment.status).toBe('draft');
    expect(experiment.observations).toBe('');
    expect(experiment.attachments).toEqual([]);
    expect(experiment.product).toBeNull();
    expect(experiment.reagents[0].massUnit).toBe('g');
    expect(experiment.reagents[0].volumeUnit).toBe('ml');
    expect(experiment.reagents[0].concentrationUnit).toBe('mol/l');
    expect(experiment.reagents[0].formula).toBe('H2O');
  });

  it('сообщает об общей ошибке записи', () => {
    const message = saveExperiments(throwingStorage('SecurityError'), [createExperiment()]);
    expect(message).toBe('Не удалось сохранить данные журнала');
  });
});
