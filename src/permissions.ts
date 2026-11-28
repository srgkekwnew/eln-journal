import type { Experiment } from './types';

/** Минимальная часть записи, нужная для проверки уровня доступа. */
type AccessibleExperiment = Pick<Experiment, 'isShared' | 'sharedRole'>;

/**
 * Viewer — соавтор с ролью «только просмотр». Владелец и editor могут
 * изменять запись; у собственной записи sharedRole всегда null.
 */
export function isViewer(experiment: AccessibleExperiment): boolean {
  return experiment.isShared === true && experiment.sharedRole === 'viewer';
}

/** true, если текущий пользователь может изменять содержимое записи. */
export function canEditExperiment(experiment: AccessibleExperiment): boolean {
  return !isViewer(experiment);
}

/**
 * Подпись бейджа совместной записи. Для собственной записи бейджа нет.
 * Неизвестная роль у совместной записи трактуется как editor — так же, как
 * значение по умолчанию колонки experiment_collaborators.role.
 */
export function sharedBadgeLabel(
  experiment: AccessibleExperiment,
): 'Shared: View' | 'Shared: Edit' | null {
  if (experiment.isShared !== true) return null;
  return experiment.sharedRole === 'viewer' ? 'Shared: View' : 'Shared: Edit';
}
