import { newId, todayIso } from './factory';
import type { Experiment } from './types';

export const COPY_PREFIX = 'Копия: ';

/**
 * Копия эксперимента: новый id, «Копия: …» в названии, сегодняшняя дата,
 * статус «Черновик». Реагенты получают новые id (стабильные ключи React),
 * продукт и метаданные вложений копируются, файлы дублируются вызывающей стороной.
 */
export function duplicateExperiment(source: Experiment): Experiment {
  const now = new Date().toISOString();

  return {
    ...source,
    id: newId(),
    title: `${COPY_PREFIX}${source.title.trim() || 'без названия'}`,
    date: todayIso(),
    status: 'draft',
    reagents: source.reagents.map((reagent) => ({ ...reagent, id: newId() })),
    product: source.product
      ? {
          ...source.product,
          productAttachments: source.product.productAttachments.map((attachment) => ({
            ...attachment,
            id: newId(),
            addedAt: now,
            storagePath: undefined,
          })),
        }
      : null,
    attachments: source.attachments.map((attachment) => ({
      ...attachment,
      id: newId(),
      addedAt: now,
      storagePath: undefined,
    })),
    createdAt: now,
    updatedAt: now,
  };
}
