import { beforeEach, describe, expect, it, vi } from 'vitest';

const { rpc } = vi.hoisted(() => ({ rpc: vi.fn() }));

vi.mock('./supabase', () => ({
  getSupabase: () => ({ rpc }),
}));

import { shareExperiment } from './storage';

beforeEach(() => {
  rpc.mockReset();
});

describe('shareExperiment: роль передаётся в RPC', () => {
  it('по умолчанию приглашает editor', async () => {
    rpc.mockResolvedValue({ data: 'ok', error: null });

    const result = await shareExperiment('experiment-id', ' Boris@Example.Test ');

    expect(rpc).toHaveBeenCalledWith('share_experiment', {
      p_experiment_id: 'experiment-id',
      p_email: 'boris@example.test',
      p_role: 'editor',
    });
    expect(result.success).toContain('редактировать');
  });

  it('передаёт viewer и сообщает о просмотре', async () => {
    rpc.mockResolvedValue({ data: 'ok', error: null });

    const result = await shareExperiment('experiment-id', 'boris@example.test', 'viewer');

    expect(rpc).toHaveBeenCalledWith('share_experiment', {
      p_experiment_id: 'experiment-id',
      p_email: 'boris@example.test',
      p_role: 'viewer',
    });
    expect(result.success).toContain('только просматривать');
  });

  it('понимает код updated при смене роли', async () => {
    rpc.mockResolvedValue({ data: 'updated', error: null });

    const result = await shareExperiment('experiment-id', 'boris@example.test', 'viewer');

    expect(result.success).toContain('Права обновлены');
  });

  it('переводит ошибку RPC в понятный текст', async () => {
    rpc.mockResolvedValue({
      data: null,
      error: { code: '42501', message: 'permission denied' },
    });

    const result = await shareExperiment('experiment-id', 'boris@example.test');

    expect(result.error).toContain('Нет доступа');
    expect(result.success).toBeNull();
  });
});
