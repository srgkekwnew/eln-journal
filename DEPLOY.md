# Публикация на GitHub Pages — пошагово

Инструкция для первого раза: от пустой вкладки Actions до работающего сайта.
Все настройки делаются в браузере на github.com, код приложения править не нужно.

Файл workflow уже лежит в репозитории: [`.github/workflows/deploy.yml`](./.github/workflows/deploy.yml).
Он запускается сам при каждом пуше в `main` и делает следующее: скачивает код,
ставит pnpm и зависимости, прогоняет unit-тесты, ставит Chromium для Playwright,
собирает `dist/` с секретами Supabase, прогоняет E2E-тесты по собранной версии
и публикует папку на GitHub Pages. Если падают unit- или E2E-тесты, публикация
не запускается.

---

## Шаг 0. Проверьте имя репозитория и адрес будущего сайта

GitHub Pages отдаёт проект по адресу:

```
https://<ваш-логин>.github.io/<имя-репозитория>/
```

В [`vite.config.ts`](./vite.config.ts) уже стоит `base: '/eln-journal/'`, то есть
предполагается репозиторий с именем **`eln-journal`** и адрес:

```
https://<ваш-логин>.github.io/eln-journal/
```

Проверка: откройте страницу репозитория на GitHub — имя написано в адресной
строке после логина (`github.com/<логин>/<имя>`).

> **Важно.** Если репозиторий называется иначе, сайт откроется, но останется
> белым: браузер не найдёт `/eln-journal/assets/...`. В этом случае поменяйте
> одну строку в `vite.config.ts` — `base: '/<точное-имя-репозитория>/'` — и
> запушьте снова. Если репозиторий переименовали, проверьте, что имя в `base`
> совпадает с новым (старые ссылки GitHub перенаправляет, но пути к файлам — нет).

Логин и имя репозитория понадобятся дальше только для проверки адреса.

---

## Шаг 1. Включите GitHub Pages

1. Откройте репозиторий на GitHub.
2. Сверху нажмите **Settings** (шестерёнка; если вкладок не видно — меню `⋯`).
3. В левом меню выберите **Pages**.
4. В блоке **Build and deployment** найдите поле **Source**.
5. Выберите **GitHub Actions** (не «Deploy from a branch»).
6. Нажимать «Save» не нужно — выбор применяется сразу. Появится подсказка
   вида «Use a suggested workflow…».

Почему именно Actions: workflow сам загружает готовый `dist`, а не собирает
проект из ветки. Ветка `gh-pages` при этом не нужна.

---

## Шаг 2. Добавьте секреты Supabase

Секреты — это значения, которые GitHub передаёт в сборку, не показывая их в коде
и логах. Приложению нужны два: адрес проекта Supabase и публичный ключ.

1. Откройте вкладку **Settings** вашего репозитория.
2. В левом меню: **Secrets and variables** → **Actions**
   (в старом интерфейсе: **Secrets** → **Actions**).
3. Нажмите зелёную кнопку **New repository secret** (справа).
4. Создайте первый секрет:
   - **Name:** `VITE_SUPABASE_URL`
   - **Secret:** адрес проекта из Supabase: Dashboard → **Settings** →
     **Data API** → **Project URL**. Вид: `https://abcdefghijklmno.supabase.co`
     (без слэша на конце, без кавычек и пробелов).
   - **Add secret**.
5. Нажмите **New repository secret** ещё раз:
   - **Name:** `VITE_SUPABASE_ANON_KEY`
   - **Secret:** публичный ключ из Supabase: Dashboard → **Settings** →
     **API Keys** → **Publishable key** (старое название — `anon public`).
     Вид: `sb_publishable_...` или длинная строка `eyJ...`.
   - **Add secret**.

Проверка: в списке должны быть ровно две строки — `VITE_SUPABASE_URL` и
`VITE_SUPABASE_ANON_KEY`. Имена чувствительны к регистру и должны совпадать
с workflow буква в букву; после сохранения значение больше не показывается
(это нормально, его можно только перезаписать).

Что **не** нужно добавлять: секретный ключ `sb_secret_...` / `service_role`.
Он обходит RLS, и в браузерном приложении ему не место. Публичный ключ, наоборот,
попадает в JS-бандл — так и задумано, данные защищают RLS-политики.

Эти же значения лежат в локальном `.env.local` (он в `.gitignore` и на GitHub не
попадёт) — для разработки на компьютере. В CI вместо файла используются секреты.

> **Для E2E-теста.** В проекте Supabase должен быть пользователь
> `anna@example.test` с паролем `Test1234!` (как в
> [`SUPABASE_SETUP.md`](./SUPABASE_SETUP.md), §6). Под ним Playwright входит
> в приложение, создаёт и удаляет тестовую запись.

---

## Шаг 3. Запушьте код в `main`

Workflow срабатывает на пуш в `main`, поэтому достаточно обычного коммита:

```powershell
git add .github/workflows/deploy.yml playwright.config.ts e2e package.json pnpm-lock.yaml .gitignore README.md DEPLOY.md
git commit -m "ci: deploy to GitHub Pages"
git push origin main
```

Если пуш в `main` не проходит из-за защиты ветки (branch protection), создайте
pull request — но публикация запустится только после слияния в `main`.

---

## Шаг 4. Смотрите лог сборки

1. На странице репозитория откройте вкладку **Actions**
   (если её не видно — меню `⋯` → Actions).
2. В левом списке выберите workflow **Deploy to GitHub Pages**.
3. Сверху появится запуск с названием коммита и жёлтым кружком (идёт).
   Нажмите на него.
4. Слева два блока: **Тесты и сборка** и **Публикация**. Нажмите на первый,
   чтобы раскрыть шаги (Checkout, Установка pnpm, Установка зависимостей,
   Тесты, Установка браузера Playwright, Проверка секретов, Сборка,
   E2E-тесты, Настройка GitHub Pages, Загрузка dist). Лог открывается кликом
   по шагу.
5. Зелёная галочка — шаг прошёл, красный крестик — ошибка (в логе будет причина).
6. Когда блок «Тесты и сборка» позеленел, автоматически стартует «Публикация».
   У неё в логе будет строка `Deploying to https://...` — это адрес сайта.

Первый запуск может занять 3–5 минут: ставится pnpm, скачиваются зависимости,
браузер Chromium (около 200 МБ), прогоняются 152 unit-теста и E2E smoke-тест.

Если workflow не появился во вкладке Actions вообще: проверьте, что файл лежит
именно по пути `.github/workflows/deploy.yml` (папка `.github` в корне
репозитория) и что он запушен в `main`.

---

## Шаг 5. Откройте сайт

1. Вернитесь в **Settings** → **Pages**: сверху будет ссылка
   **Your site is live at** `https://<логин>.github.io/eln-journal/`.
2. Или откройте вкладку **Deployments** (справа на главной странице репозитория):
   у последнего деплоя есть ссылка на сайт.
3. Первые минуту-две после деплоя возможен 404 — GitHub раздаёт файлы с задержкой.
4. Войдите под пользователем, созданным в Supabase (**Authentication → Users**).
   Записи и файлы подтянутся из Supabase, как локально.
5. Проверьте поиск по CAS: введите, например, `50-78-2` и нажмите Enter —
   должны подставиться формула `C9H8O4`, молярная масса и 2D-структура.
   В DevTools → Network запросы идут на `pubchem.ncbi.nlm.nih.gov` напрямую:
   на статическом сайте прокси Vite нет, но PubChem разрешает CORS.

Сайт статический: обновление страницы и прямые ссылки работают, потому что
в приложении нет клиентского роутера. Отдельный `404.html` не нужен.

### PWA на GitHub Pages

Сборка сама кладёт в `dist/` файлы `manifest.webmanifest`, `sw.js` и
`workbox-*.js`; специальных настроек Pages не нужно. Service Worker получает
scope `/eln-journal/` и работает на HTTPS, который GitHub Pages даёт по
умолчанию.

1. Откройте сайт и установите приложение из адресной строки Chrome/Edge
   или через «Добавить на главный экран» на телефоне.
2. DevTools → **Application → Manifest** — `LabProb`, `standalone`, иконки
   192/512/maskable; **Application → Service Workers** — `sw.js` activated.
3. `registerType: 'autoUpdate'`: новый Service Worker активируется сам. Уже
   открытая вкладка продолжает работать со старым JS до перезагрузки — после
   деплоя обновите страницу или закройте все вкладки приложения. Если видите
   старую версию, в DevTools нажмите **Update / Unregister** у Service Worker.
4. Офлайн открывается только оболочка. Записи, вход и вложения требуют
   Supabase и без сети недоступны.

---

## Шаг 6. Разрешите адрес сайта в Supabase (обязательно для Google и писем)

Вход по паролю работает и без этой настройки. Но **регистрация с подтверждением
почты и Google OAuth без неё не работают**: Supabase молча заменит адрес возврата
на Site URL, и после Google можно оказаться на `localhost`.

1. Supabase Dashboard → **Authentication** → **URL Configuration**.
2. **Site URL:** `https://srgkekwnew.github.io/eln-journal/`.
3. **Redirect URLs** — добавьте три адреса:
   - `https://srgkekwnew.github.io/eln-journal/`
   - `http://localhost:5173/eln-journal/`
   - `http://localhost:4173/eln-journal/`
4. **Save**.
5. В Google Cloud → **Authorized redirect URIs** укажите не адрес сайта, а callback
   Supabase: `https://xmkkhgxxuevqtwbzsnlh.supabase.co/auth/v1/callback`.

Подробная настройка Email и Google — в [`SUPABASE_SETUP.md`](./SUPABASE_SETUP.md), §11.

---

## Если что-то сломалось

| Что видно | Причина | Что делать |
|---|---|---|
| Шаг «Проверка секретов» красный, в логе «Не заданы секреты…» | Секреты не добавлены или названы иначе | Шаг 2; имена — `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` |
| Шаг «Установка зависимостей» красный, `ERR_PNPM_OUTDATED_LOCKFILE` | `package.json` и `pnpm-lock.yaml` разошлись | Локально выполните `.\run.cmd install`, закоммитьте обновлённый `pnpm-lock.yaml` |
| Шаг «Тесты» красный | Unit-тест действительно упал | Откройте лог, воспроизведите локально `.\run.cmd test` |
| Шаг «E2E-тесты (Playwright)» красный, `Invalid login credentials` | В Supabase нет пользователя `anna@example.test` / `Test1234!` или другой пароль | Создайте пользователя по [`SUPABASE_SETUP.md`](./SUPABASE_SETUP.md), §6 |
| Шаг «E2E-тесты (Playwright)» красный, `Executable doesn't exist ... chromium` | Браузер Playwright не установился | Локально `pnpm exec playwright install chromium`; в CI проверьте шаг «Установка браузера Playwright» |
| Шаг «E2E-тесты (Playwright)» красный, `Timed out waiting ... webServer` | Не собрался `dist/` или порт 4173 занят | Проверьте шаг «Сборка»; локально повторите `.\run.cmd build`, затем `.\run.cmd e2e` |
| Деплой красный, «Pages site not found» / «Get Pages site failed» | Pages не переключён на GitHub Actions | Шаг 1 |
| Сайт открылся, но белый экран, в консоли 404 на `/eln-journal/assets/...` | `base` не совпадает с именем репозитория | Шаг 0, поправьте `base` и запушьте |
| Сайт открылся, но пишет «Не настроено подключение к Supabase» | В сборку попали пустые значения | Проверьте секреты и перезапустите: Actions → Deploy to GitHub Pages → **Run workflow** |
| Вход не работает, в консоли ошибка Supabase / CORS | Неверный `VITE_SUPABASE_URL` или ключ | Сверьте значения с Dashboard → Settings |
| После Google вернуло на `localhost`, хотя открыт прод | В Supabase не разрешён прод-адрес или Site URL указывает на localhost | Шаг 6: Site URL и Redirect URLs — прод-адрес; пересоберите сайт после правки кода |
| Google: `redirect_uri_mismatch` | В Google Cloud указан адрес сайта вместо callback Supabase | Authorized redirect URI: `https://xmkkhgxxuevqtwbzsnlh.supabase.co/auth/v1/callback` |
| Письмо подтверждения не приходит | Спам, лимит встроенной почты Supabase или неверный шаблон | Проверьте «Спам», Authentication → Logs и шаблон Confirm signup; для реальных пользователей подключите SMTP |
| После ссылки из письма снова экран входа | Не задеплоена сборка с `detectSessionInUrl` или ссылка истекла | Проверьте деплой; запросите новое письмо |
| Поиск по CAS не работает, в консоли `TypeError: Failed to fetch` | PubChem недоступен, сеть/блокировщик режет запрос или сервис изменил CORS | Откройте `https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/name/50-78-2/property/MolecularFormula/JSON` в браузере; посмотрите DevTools → Network |

Перезапуск без нового коммита: **Actions** → **Deploy to GitHub Pages** →
**Run workflow** → ветка `main` → **Run workflow**.

---

## Как PubChem работает на GitHub Pages

Прокси Vite (`/pubchem`, `/pugview`, `/ghs-img`) существует только у dev-сервера,
поэтому production-сборка обращается к PubChem **напрямую**. Это возможно, потому
что PubChem присылает `Access-Control-Allow-Origin: *` — браузер разрешает
и `fetch` JSON, и загрузку картинок (`<img>`).

Проверено на живом API (28.11.2026):

```
GET https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/name/50-78-2/property/.../JSON
  → 200, access-control-allow-origin: *
GET https://pubchem.ncbi.nlm.nih.gov/rest/pug_view/data/compound/2244/JSON?heading=GHS+Classification
  → 200, access-control-allow-origin: *
```

Как это устроено в коде:

- [`src/pubchemTransport.ts`](./src/pubchemTransport.ts) выбирает транспорт:
  `import.meta.env.PROD ? 'direct' : 'proxy'`;
- dev-сервер (`.\run.cmd dev`) ходит через прокси Vite, как раньше;
- production-сборка (`vite build`, в том числе локальный `.\run.cmd preview`)
  строит абсолютные адреса `https://pubchem.ncbi.nlm.nih.gov/...`;
- `src/pubchem.ts` и `src/ghs.ts` принимают транспорт параметром, поэтому тесты
  проверяют оба режима без запуска браузера.

Что это значит на практике: CAS-поиск, 2D-структуры и GHS-пиктограммы работают
на сайте так же, как локально. Если PubChem временно недоступен (или сеть
блокирует запрос), интерфейс покажет «PubChem недоступен — заполните данные
вручную» и не потеряет ручной ввод.

**Если PubChem когда-нибудь уберёт CORS**, понадобится посредник. Варианты по
возрастанию сложности: публичный CORS-прокси (`https://corsproxy.io/?url=...`,
`https://api.allorigins.win/get?url=...`) с риском лимитов и зависимости от
чужого сервиса, либо своя Supabase Edge Function / Cloudflare Worker. Сейчас
это не нужно и в коде не реализовано.

---

## Проверка локально перед пушем

```powershell
.\run.cmd test     # 152 unit-теста
.\run.cmd build    # dist/ с путями /eln-journal/assets/...
.\run.cmd e2e      # Playwright smoke по собранной версии (нужен dist)
.\run.cmd preview  # собранная версия: http://localhost:4173/eln-journal/
```

Перед первым `e2e` один раз скачайте Chromium: `pnpm exec playwright install chromium`
(или `pnpm exec playwright install --with-deps chromium` в CI/Linux).

`preview` запускает production-сборку, поэтому PubChem-запросы в нём идут
напрямую — это удобный способ проверить поведение сайта, не дожидаясь деплоя.
Dev-сервер же использует прокси Vite.

После появления `base` dev-сервер тоже открывается по адресу
**http://localhost:5173/eln-journal/** (с корня Vite перенаправляет туда).
