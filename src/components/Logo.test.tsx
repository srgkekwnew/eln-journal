import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import Logo from './Logo';

describe('Logo', () => {
  it('показывает фирменный знак и название LabProb', () => {
    const html = renderToStaticMarkup(<Logo onClick={() => undefined} />);

    expect(html).toContain('LabProb');
    expect(html).toContain('logo.svg');
    expect(html).not.toContain('lucide-flask-conical');
    expect(html).toContain('cursor-pointer');
    expect(html).toContain('aria-label="LabProb — на главную"');
  });

  it('без обработчика остаётся брендингом, а не кнопкой возврата', () => {
    const html = renderToStaticMarkup(<Logo />);

    expect(html).toContain('LabProb');
    expect(html).toContain('aria-label="LabProb"');
    expect(html).not.toContain('на главную');
  });
});
