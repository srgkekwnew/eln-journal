import { expect, test, type Page } from '@playwright/test';

/**
 * Smoke-тест основного сценария: вход → создание опыта с реагентом →
 * запись появляется в списке → удаление, чтобы не засорять базу.
 *
 * Учётная запись должна существовать в Supabase (см. SUPABASE_SETUP.md, §6).
 * Значения можно переопределить через E2E_EMAIL / E2E_PASSWORD.
 */
const EMAIL = process.env.E2E_EMAIL?.trim() || 'anna@example.test';
const PASSWORD = process.env.E2E_PASSWORD || 'Test1234!';
const TITLE = 'Smoke Test Experiment';

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

async function login(page: Page): Promise<void> {
  await page.goto('/eln-journal/');

  await expect(page.getByRole('form', { name: 'Вход в журнал' })).toBeVisible();
  await page.getByLabel('Email').fill(EMAIL);
  await page.getByLabel('Пароль').fill(PASSWORD);
  await page.getByRole('button', { name: 'Войти', exact: true }).click();

  // Кнопка появляется только после восстановления сессии и загрузки записей.
  await expect(page.getByRole('button', { name: 'Новый опыт' })).toBeVisible({
    timeout: 30_000,
  });
}

/**
 * Убирает записи с тем же названием, оставшиеся от упавших прогонов.
 * Иначе несколько карточек с одинаковым названием нарушат строгий локатор.
 */
async function removeLeftovers(page: Page): Promise<void> {
  const search = page.getByLabel('Поиск');
  await search.fill(TITLE);

  const list = page.getByRole('complementary', { name: 'Список экспериментов' });
  const matches = list.getByRole('button', {
    name: new RegExp(`^${escapeRegExp(TITLE)}\\b`),
  });

  while ((await matches.count()) > 0) {
    const before = await matches.count();
    await matches.first().click();
    await page.getByRole('button', { name: 'Удалить', exact: true }).click();
    await expect(matches).toHaveCount(before - 1);
  }

  await search.fill('');
}

test.describe('ELN smoke', () => {
  test('переключает вкладки входа и регистрации', async ({ page }) => {
    await page.goto('/eln-journal/');

    await expect(page.getByRole('form', { name: 'Вход в журнал' })).toBeVisible();

    await page.getByRole('tab', { name: 'Регистрация' }).click();
    await expect(page.getByRole('form', { name: 'Регистрация в журнале' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Зарегистрироваться', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Войти через Google' })).toBeVisible();

    await page.getByRole('tab', { name: 'Вход' }).click();
    await expect(page.getByRole('form', { name: 'Вход в журнал' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Войти', exact: true })).toBeVisible();
  });

  test('создаёт опыт с реагентом, показывает его в списке и удаляет', async ({ page }) => {
    // Подтверждаем window.confirm при удалении записи.
    page.on('dialog', (dialog) => dialog.accept());

    await test.step('Вход тестовым пользователем', async () => {
      await login(page);
      await removeLeftovers(page);
    });

    await test.step('Создание опыта и добавление реагентов', async () => {
      await page.getByRole('button', { name: 'Новый опыт' }).click();
      await page.getByLabel('Название').fill(TITLE);

      // Первый реагент уже есть в новой записи; заполняем его и добавляем второй.
      await page.getByLabel('Формула реагента 1', { exact: true }).fill('H2SO4');
      await page.getByLabel('Масса реагента 1', { exact: true }).fill('1');
      await page.getByLabel('Эквиваленты реагента 1', { exact: true }).fill('1');

      await page.getByRole('button', { name: 'Реагент', exact: true }).click();
      await page.getByLabel('Формула реагента 2', { exact: true }).fill('NaOH');
      await page.getByLabel('Масса реагента 2', { exact: true }).fill('1');
      await page.getByLabel('Эквиваленты реагента 2', { exact: true }).fill('1');

      await page.getByRole('button', { name: 'Сохранить' }).click();
    });

    await test.step('Запись появилась в списке слева', async () => {
      const list = page.getByRole('complementary', { name: 'Список экспериментов' });
      const item = list.getByRole('button', {
        name: new RegExp(`^${escapeRegExp(TITLE)}\\b`),
      });

      await expect(item).toHaveCount(1);
      await expect(item).toBeVisible();
      await expect(item).toContainText('реагентов: 2');
    });

    await test.step('Удаление записи', async () => {
      const list = page.getByRole('complementary', { name: 'Список экспериментов' });
      const item = list.getByRole('button', {
        name: new RegExp(`^${escapeRegExp(TITLE)}\\b`),
      });

      await item.click();
      await page.getByRole('button', { name: 'Удалить', exact: true }).click();
      await expect(item).toHaveCount(0);
    });
  });
});
