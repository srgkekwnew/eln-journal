import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import App from './App';
import LoginScreen from './components/LoginScreen';

const noop = () => undefined;

describe('App (смоук-тест)', () => {
  it('без сессии показывает экран входа с тремя способами', () => {
    const html = renderToStaticMarkup(<App />);

    expect(html).toContain('Лабораторный журнал');
    expect(html).toContain('Почта и пароль');
    expect(html).toContain('Код из письма');
    expect(html).toContain('Внешний аккаунт');
    expect(html).toContain('Войти');
  });
});

describe('LoginScreen', () => {
  it('показывает предупреждение о mock-входе', () => {
    const html = renderToStaticMarkup(<LoginScreen onLogin={noop} />);

    expect(html).toContain('Учебный mock-вход');
    expect(html).toContain('Не используйте настоящие пароли');
    expect(html).toContain('данные не защищены');
  });

  it('по умолчанию открыта вкладка «Почта и пароль»', () => {
    const html = renderToStaticMarkup(<LoginScreen onLogin={noop} />);

    expect(html).toContain('Email');
    expect(html).toContain('Пароль');
    expect(html).toContain('Войти');
    expect(html).not.toContain('Получить код');
  });
});
