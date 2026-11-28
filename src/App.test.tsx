import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import App from './App';
import LoginScreen from './components/LoginScreen';

const noop = () => undefined;

describe('App (смоук-тест)', () => {
  it('до восстановления сессии показывает экран загрузки', () => {
    const html = renderToStaticMarkup(<App />);

    expect(html).toContain('Проверяю сессию');
  });
});

describe('LoginScreen', () => {
  it('показывает вкладки входа и регистрации', () => {
    const html = renderToStaticMarkup(<LoginScreen onLogin={noop} />);

    expect(html).toContain('Email');
    expect(html).toContain('Пароль');
    expect(html).toContain('Вход');
    expect(html).toContain('Регистрация');
    expect(html).toContain('Войти');
    expect(html).not.toContain('Код из письма');
    expect(html).not.toContain('Внешний аккаунт');
    expect(html).not.toContain('Учебный mock-вход');
  });

  it('показывает кнопку входа через Google с фирменной иконкой', () => {
    const html = renderToStaticMarkup(<LoginScreen onLogin={noop} />);

    expect(html).toContain('Войти через Google');
    expect(html).toContain('#4285F4');
    expect(html).toContain('#EA4335');
  });

  it('объясняет, где хранятся данные', () => {
    const html = renderToStaticMarkup(<LoginScreen onLogin={noop} />);

    expect(html).toContain('хранятся в Supabase');
  });

  it('показывает ошибку возврата с почты или из Google', () => {
    const html = renderToStaticMarkup(
      <LoginScreen onLogin={noop} initialError="Ссылка из письма устарела" />,
    );

    expect(html).toContain('Ссылка из письма устарела');
  });

  it('показывает бренд LabProb и подзаголовок над формой', () => {
    const html = renderToStaticMarkup(<LoginScreen onLogin={noop} />);

    expect(html).toContain('LabProb');
    expect(html).toContain('Электронный лабораторный журнал');
  });
});
