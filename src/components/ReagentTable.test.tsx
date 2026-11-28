import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { createReagent } from '../factory';
import type { Reagent } from '../types';
import ReagentTable from './ReagentTable';

const noop = () => undefined;

function makeReagent(patch: Partial<Reagent> = {}): Reagent {
  return { ...createReagent(), id: 'reagent-1', ...patch };
}

function render(reagents: Reagent[], readOnly = false): string {
  return renderToStaticMarkup(
    <ReagentTable
      reagents={reagents}
      errors={{}}
      canAdd
      limitingId={null}
      readOnly={readOnly}
      onChange={noop}
      onAdd={noop}
      onRemove={noop}
      onReorder={noop}
    />,
  );
}

describe('ReagentTable', () => {
  it('делает миниатюру структуры кнопкой для увеличения', () => {
    const html = render([
      makeReagent({ formula: 'C9H8O4', pubchemCid: 2244, mass: 1, molarMass: 180.16 }),
    ]);

    expect(html).toContain('Открыть структуру C9H8O4');
    expect(html).toContain('/pubchem/compound/cid/2244/PNG');
  });

  it('без CID структуру не предлагает', () => {
    const html = render([makeReagent({ formula: 'H2O' })]);

    expect(html).not.toContain('Открыть структуру');
    expect(html).toContain('Структура появится после поиска по CAS');
  });

  it('в режиме просмотра блокирует поля и добавление', () => {
    const html = render([makeReagent({ formula: 'H2O' })], true);

    expect(html).toContain('Режим просмотра: таблица доступна только для чтения.');
    expect(html).toMatch(/<input[^>]*disabled[^>]*aria-label="Формула реагента 1"/);
    expect(html).toMatch(/<input[^>]*disabled[^>]*aria-label="CAS реагента 1"/);
  });
});
