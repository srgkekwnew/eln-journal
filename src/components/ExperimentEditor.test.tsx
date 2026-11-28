import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { createExperiment } from '../factory';
import type { Experiment } from '../types';
import ExperimentEditor from './ExperimentEditor';

const noop = () => undefined;
const asyncNoop = async () => undefined;

function draftWith(role: 'viewer' | 'editor' | null): Experiment {
  const draft = createExperiment('owner-id');
  draft.id = 'experiment-id';
  draft.title = 'Синтез аспирина';
  draft.isShared = role !== null;
  draft.sharedRole = role;
  return draft;
}

function render(draft: Experiment, isOwner: boolean): string {
  return renderToStaticMarkup(
    <ExperimentEditor
      draft={draft}
      dirty={false}
      saving={false}
      isOwner={isOwner}
      attachmentsDisabled={false}
      errors={{}}
      onChange={noop}
      onReagentChange={noop}
      onAddReagent={noop}
      onRemoveReagent={noop}
      onReorderReagents={noop}
      onProductChange={noop}
      onAddAttachment={asyncNoop}
      onRemoveAttachment={asyncNoop}
      onAddProductAttachment={asyncNoop}
      onRemoveProductAttachment={asyncNoop}
      onDuplicate={noop}
      onShare={noop}
      shareDisabled={false}
      onSave={noop}
      onDelete={noop}
      onBack={noop}
    />,
  );
}

describe('ExperimentEditor: режим просмотра', () => {
  it('показывает баннер и скрывает изменяющие действия у viewer', () => {
    const html = render(draftWith('viewer'), false);

    expect(html).toContain('У вас режим просмотра. Запись доступна только для чтения.');
    expect(html).toContain('Shared: View');
    expect(html).toContain('Дублировать');
    expect(html).not.toContain('>Сохранить<');
    expect(html).not.toContain('Поделиться');
    expect(html).not.toContain('>Удалить<');
  });

  it('блокирует поля ввода и текстовые области у viewer', () => {
    const html = render(draftWith('viewer'), false);

    expect(html).toMatch(/id="experiment-title"[^>]*disabled/);
    expect(html).toMatch(/id="experiment-date"[^>]*disabled/);
    expect(html).toMatch(/id="experiment-observations"[^>]*disabled/);
    expect(html).toMatch(/id="experiment-conclusion"[^>]*disabled/);
    expect(html).toMatch(/id="product-formula"[^>]*disabled/);
    expect(html).toContain('Режим просмотра: файлы можно только скачать.');
  });

  it('оставляет редактор обычным для editor', () => {
    const html = render(draftWith('editor'), false);

    expect(html).not.toContain('У вас режим просмотра');
    expect(html).toContain('Shared: Edit');
    expect(html).toContain('>Сохранить<');
    expect(html).not.toMatch(/id="experiment-title"[^>]*disabled/);
  });

  it('для собственной записи показывает «Поделиться» и «Удалить»', () => {
    const html = render(draftWith(null), true);

    expect(html).not.toContain('Shared:');
    expect(html).not.toContain('У вас режим просмотра');
    expect(html).toContain('>Сохранить<');
    expect(html).toContain('>Поделиться<');
    expect(html).toContain('>Удалить<');
  });

  it('владелец остаётся владельцем даже при устаревшем isShared/sharedRole', () => {
    const html = render(draftWith('viewer'), true);

    expect(html).not.toContain('У вас режим просмотра');
    expect(html).not.toContain('Shared:');
    expect(html).toContain('>Сохранить<');
    expect(html).toContain('>Поделиться<');
    expect(html).toContain('>Удалить<');
  });
});
