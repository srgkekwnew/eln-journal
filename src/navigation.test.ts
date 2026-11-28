import { describe, expect, it, vi } from 'vitest';
import { canLeaveExperiment, UNSAVED_EXIT_MESSAGE } from './navigation';

describe('возврат из редактора на дашборд', () => {
  it('без несохранённых правок закрывает редактор без вопроса', () => {
    const confirm = vi.fn(() => false);

    expect(canLeaveExperiment(false, confirm)).toBe(true);
    expect(confirm).not.toHaveBeenCalled();
  });

  it('с несохранёнными правками спрашивает точный текст подтверждения', () => {
    const confirm = vi.fn(() => true);

    expect(canLeaveExperiment(true, confirm)).toBe(true);
    expect(confirm).toHaveBeenCalledWith(
      'У вас есть несохраненные изменения. Вы уверены, что хотите выйти?',
    );
    expect(UNSAVED_EXIT_MESSAGE).toBe(
      'У вас есть несохраненные изменения. Вы уверены, что хотите выйти?',
    );
  });

  it('при отказе оставляет редактор открытым', () => {
    expect(canLeaveExperiment(true, () => false)).toBe(false);
  });
});
