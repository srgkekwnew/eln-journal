import { describe, expect, it } from 'vitest';
import { canEditExperiment, isViewer, sharedBadgeLabel } from './permissions';
import type { ShareRole } from './types';

function access(isShared: boolean, sharedRole: ShareRole | null) {
  return { isShared, sharedRole };
}

describe('права доступа к совместной записи', () => {
  it('viewer — только чтение', () => {
    const experiment = access(true, 'viewer');

    expect(isViewer(experiment)).toBe(true);
    expect(canEditExperiment(experiment)).toBe(false);
  });

  it('editor может редактировать', () => {
    const experiment = access(true, 'editor');

    expect(isViewer(experiment)).toBe(false);
    expect(canEditExperiment(experiment)).toBe(true);
  });

  it('владелец и новая запись не считаются просмотром', () => {
    expect(isViewer(access(false, null))).toBe(false);
    expect(canEditExperiment(access(false, null))).toBe(true);
  });

  it('бейдж показывает роль только у чужой записи', () => {
    expect(sharedBadgeLabel(access(true, 'viewer'))).toBe('Shared: View');
    expect(sharedBadgeLabel(access(true, 'editor'))).toBe('Shared: Edit');
    // Неизвестная роль у совместной записи трактуется как editor.
    expect(sharedBadgeLabel(access(true, null))).toBe('Shared: Edit');
    expect(sharedBadgeLabel(access(false, null))).toBeNull();
  });
});
