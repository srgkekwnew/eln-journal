/** Текст подтверждения при возврате из редактора с несохранёнными правками. */
export const UNSAVED_EXIT_MESSAGE =
  'У вас есть несохраненные изменения. Вы уверены, что хотите выйти?';

export type ConfirmFn = (message: string) => boolean;

/**
 * Возврат из редактора на дашборд.
 * Без несохранённых правок редактор закрывается сразу; с правками — только
 * после подтверждения пользователя.
 */
export function canLeaveExperiment(dirty: boolean, confirm: ConfirmFn): boolean {
  if (!dirty) return true;
  return confirm(UNSAVED_EXIT_MESSAGE);
}
