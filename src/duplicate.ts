import { newId, todayIso } from './factory';
import type { Experiment } from './types';

export const COPY_PREFIX = 'Копия: ';

/**
 * Копия эксперимента: новый id, «Копия: …» в названии, сегодняшняя дата,
 * статус «Черновик». Копия всегда принадлежит текущему пользователю, даже если
 * исходная запись была совместной. Реагенты получают новые id (стабильные ключи
 * React), продукт и метаданные вложений копируются, файлы дублирует App.
 */
export function duplicateExperiment(source: Experiment, ownerId: string): Experiment {
  const now = new Date().toISOString();

  return {
    ...source,
    id: newId(),
    ownerId,
    isShared: false,
    sharedRole: null,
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
