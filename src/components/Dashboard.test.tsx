import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import Dashboard from './Dashboard';
import { createExperiment } from '../factory';
import type { Experiment } from '../types';

function makeExperiment(index: number, title: string, updatedAt: string): Experiment {
  const experiment = createExperiment();
  experiment.id = `id-${index}`;
  experiment.title = title;
  experiment.observations = `Наблюдение ${index}`;
  experiment.updatedAt = updatedAt;
  return experiment;
}

const noop = () => undefined;

describe('Dashboard', () => {
  it('показывает заглушку, когда записей нет', () => {
    const html = renderToStaticMarkup(<Dashboard experiments={[]} onOpen={noop} />);

    expect(html).toContain('У вас пока нет экспериментов');
    expect(html).toContain('+ Новый опыт');
  });

  it('показывает роль Shared: View у совместной записи viewer', () => {
    const experiment = makeExperiment(1, 'Опыт коллеги', '2026-11-01T10:00:00.000Z');
    experiment.ownerId = 'другой-владелец';
    experiment.isShared = true;
    experiment.sharedRole = 'viewer';

    const html = renderToStaticMarkup(<Dashboard experiments={[experiment]} onOpen={noop} />);

    expect(html).toContain('Shared: View');
  });

  it('показывает роль Shared: Edit у совместной записи editor', () => {
    const experiment = makeExperiment(1, 'Опыт коллеги', '2026-11-01T10:00:00.000Z');
    experiment.ownerId = 'другой-владелец';
    experiment.isShared = true;
    experiment.sharedRole = 'editor';

    const html = renderToStaticMarkup(<Dashboard experiments={[experiment]} onOpen={noop} />);

    expect(html).toContain('Shared: Edit');
  });

  it('не показывает бейдж у собственной записи', () => {
    const experiment = makeExperiment(1, 'Свой опыт', '2026-11-01T10:00:00.000Z');

    const html = renderToStaticMarkup(<Dashboard experiments={[experiment]} onOpen={noop} />);

    expect(html).not.toContain('Shared:');
  });

  it('делит записи на страницы по 6 и сортирует свежие сверху', () => {
    const experiments = Array.from({ length: 7 }, (_, index) =>
      makeExperiment(
        index,
        `Опыт ${index + 1}`,
        `2026-11-${String(index + 1).padStart(2, '0')}T10:00:00.000Z`,
      ),
    );

    const html = renderToStaticMarkup(<Dashboard experiments={experiments} onOpen={noop} />);

    expect((html.match(/hover:border-primary/g) ?? []).length).toBe(6);
    expect(html).toContain('Опыт 7');
    expect(html).not.toContain('Опыт 1');
    expect(html).toContain('Вперёд');
    expect(html).toContain('Страница 1 из 2');
  });
});
