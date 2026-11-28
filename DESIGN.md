---
version: alpha
name: ELN Journal — OdanLab-inspired
description: Дизайн-система локального электронного лабораторного журнала: спокойная нейтральная база, один малиновый акцент, плоские карточки с тонкими рамками, плотные таблицы с воздушными строками.
---

# Лабораторный журнал — дизайн-система

## Overview

Интерфейс — рабочий инструмент исследователя, а не витрина. Он должен читаться как аккуратный лабораторный бланк: много белого пространства, тонкие линии, спокойная типографика и ровно один акцентный цвет, который всегда означает «действие».

Визуальный язык взят с референса OdanLab: белые карточки на светло-серой подложке, тонкие рамки вместо теней, малиновый акцент для главных действий и активных состояний, мягкие пастельные заливки для статусов и уведомлений. Из референса переносится только оформление — не функции (схемы реакций, ЯМР, каталоги, вкладки аналитики нам не нужны).

Плотность — средняя: 14 px основной текст, 36 px контролы, 12–16 px внутренние отступы карточек. Интерфейс рассчитан на десктоп от 1280 px; от 768 px работают две панели (список 320 px + редактор), уже 768 px — мобильный master-detail: на экране либо список, либо редактор.

## Brand

Фирменный знак — **колба в малиновом круге**. Это единственное место, где малиновый залит большой плоскостью; в интерфейсе он остаётся акцентом кнопок и активных состояний.

- Файл: [`public/logo.svg`](./public/logo.svg), `viewBox 0 0 64 64`. Круг `#C2185B`, белый силуэт колбы, жидкость `#F8D6E1`, белые пузырьки и тонкое внутреннее кольцо `white/16%`.
- В шапке и на экране входа знак показывается **36×36 px** рядом с названием LabProb (20 px / 600). Минимальный размер — 24 px; ниже детали жидкости не читаются.
- Favicon: `favicon.ico` (16/32/48), `favicon-32x32.png`, SVG-иконка `logo.svg`; Apple Touch Icon 180×180 — плотный малиновый квадрат с колбой; PWA-иконки 192/512 и maskable 512 — по тем же правилам.
- Знак не перекрашивается, не наклоняется и не обводится тенью. На тёмной теме круг остаётся `#C2185B`, а не `dark-primary`: это бренд, а не элемент управления.

## Colors

База нейтральная, акцент один. Малиновый используется для главной кнопки экрана, активного состояния навигации/фильтра, текстовых действий и ссылок. Пастельные заливки — только для статусов, чипов и уведомлений.

- **Primary — малиновый (#C2185B):** единственный акцент. Главная кнопка, активный сегмент фильтра, текстовые действия («+ Новый опыт», «Удалить»), иконка удаления строки.
- **Primary Soft (#FCE4EC):** заливка выбранной карточки, активного сегмента, вторичных кнопок-действий.
- **Text (#1E2329 / #5F6B7A / #8A9199):** три уровня — заголовки, основной вторичный текст, метаданные и подписи.
- **Surface (#FFFFFF) на Sunken (#F6F7F9):** карточки на подложке. Разделение — рамкой `#E6E9EE`, а не тенью.
- **Success (#1F7A4D на #E7F4EC):** статус «Завершён», сохранение.
- **Warning (#B26A00 на #FDF1E0):** предупреждения (например, выход > 100 %).
- **Danger (#C62828 на #FDECEA):** ошибки валидации. Удаление оформляется малиновым акцентом, а не «красной кнопкой».

```yaml
colors:
  primary: "#C2185B"
  primary-hover: "#AD1457"
  primary-active: "#8E0E45"
  primary-soft: "#FCE4EC"
  primary-soft-strong: "#F8D6E1"
  on-primary: "#FFFFFF"
  text-primary: "#1E2329"
  text-secondary: "#5F6B7A"
  text-muted: "#8A9199"
  text-placeholder: "#A9B0B8"
  surface: "#FFFFFF"
  surface-muted: "#F4F6F8"
  surface-sunken: "#F6F7F9"
  border: "#E6E9EE"
  border-strong: "#D3D8DF"
  divider: "#EEF1F5"
  success: "#1F7A4D"
  success-soft: "#E7F4EC"
  warning: "#B26A00"
  warning-soft: "#FDF1E0"
  danger: "#C62828"
  danger-soft: "#FDECEA"
  focus-ring: "rgba(194, 24, 91, 0.18)"

  dark-background: "#0F1318"
  dark-surface: "#161B22"
  dark-surface-muted: "#1C222B"
  dark-border: "#262D38"
  dark-border-strong: "#333C49"
  dark-text-primary: "#E6EAF0"
  dark-text-secondary: "#AEB8C4"
  dark-text-muted: "#8A94A3"
  dark-primary: "#E85C93"
  dark-primary-hover: "#F0709F"
  dark-primary-active: "#C9457A"
  dark-on-primary: "#1A0A11"
  dark-primary-soft: "#3A1C29"
  dark-success: "#4CC38A"
  dark-warning: "#E5A75B"
  dark-danger: "#F27C74"
```

### Тёмная тема

Тема переключается в шапке кнопкой с иконкой солнца/луны. Технически на `<html>`
добавляется класс `dark`, а цветовые токены объявлены как CSS-переменные, поэтому
все компоненты перекрашиваются без перерисовки классов. Выбор пользователя
сохраняется в `localStorage` (`eln.v1.theme`); если выбора нет — используется
системная настройка `prefers-color-scheme`.

| Роль | Светлая | Тёмная |
|---|---|---|
| background | `#F6F7F9` | `#0F1318` |
| surface (карточки) | `#FFFFFF` | `#161B22` |
| surface-muted | `#F4F6F8` | `#1C222B` |
| border | `#E6E9EE` | `#262D38` |
| text-primary | `#1E2329` | `#E6EAF0` |
| text-secondary | `#5F6B7A` | `#AEB8C4` |
| text-muted | `#8A9199` | `#8A94A3` |
| primary | `#C2185B` | `#E85C93` |
| on-primary | `#FFFFFF` | `#1A0A11` |
| primary-soft | `#FCE4EC` | `#3A1C29` |
| success | `#1F7A4D` | `#4CC38A` |
| warning | `#B26A00` | `#E5A75B` |
| danger | `#C62828` | `#F27C74` |

Правила тёмной темы:

- Акцент в тёмной теме светлее, а текст на нём — тёмный: контраст ≈ 6.3:1. Белый текст на `#E85C93` не проходит AA.
- Пастельные заливки (soft) становятся глубокими тонированными (`#3A1C29`), а не светлыми — иначе карточки «светятся».
- Тени почти не видны на тёмном: границы карточек чуть светлее фона (`#262D38`), модальные слои получают `0 8px 24px rgb(0 0 0 / 55%)`.
- Обводка фокуса — акцент с прозрачностью 20–25 %, как в светлой теме.

## Typography

Один шрифт — **Inter** (fallback: `system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif`). Иерархия строится весом и размером, а не цветом: заголовки 600, текст 400, подписи 500–600.

- Заголовок страницы — 28 px / 600, лёгкое отрицательное межбуквенное.
- Заголовок раздела — 18 px / 600; заголовок карточки — 15 px / 600.
- Основной текст — 14 px / 400 / 1.5; мелкий — 13 px.
- Подписи полей и метаданные — 12 px / 600, серые.
- Заголовки колонок таблиц — 11 px / 600, uppercase, разрядка 0.06em, серый `#8A9199`.
- Числа, CAS, формулы, массы — табличные цифры (`tnum`), 13 px / 500.
- Формулы в чипах — 13 px / 600 с подстрочными индексами (C₆H₆), без курсива.

```yaml
typography:
  title-page:
    fontFamily: Inter
    fontSize: 28px
    fontWeight: 600
    lineHeight: 1.2
    letterSpacing: -0.01em
  title-section:
    fontFamily: Inter
    fontSize: 18px
    fontWeight: 600
    lineHeight: 1.3
  title-card:
    fontFamily: Inter
    fontSize: 15px
    fontWeight: 600
    lineHeight: 1.35
  body:
    fontFamily: Inter
    fontSize: 14px
    fontWeight: 400
    lineHeight: 1.5
  body-sm:
    fontFamily: Inter
    fontSize: 13px
    fontWeight: 400
    lineHeight: 1.45
  label:
    fontFamily: Inter
    fontSize: 12px
    fontWeight: 600
    lineHeight: 1.2
  label-caps:
    fontFamily: Inter
    fontSize: 11px
    fontWeight: 600
    lineHeight: 1.2
    letterSpacing: 0.06em
  data:
    fontFamily: Inter
    fontSize: 13px
    fontWeight: 500
    lineHeight: 1.3
    fontFeature: "tnum"
  data-strong:
    fontFamily: Inter
    fontSize: 15px
    fontWeight: 600
    lineHeight: 1.2
    fontFeature: "tnum"
```

## Layout

Сетка — 8 px, все отступы кратны 4. Каркас: заголовок страницы → сетка из двух панелей (список 320–360 px, редактор — остальное) → карточки внутри панелей.

- Внешние отступы страницы — 24 px; зазор между панелями — 16 px.
- Внутренние отступы карточек — 20 px; заголовок карточки отделён рамкой.
- Строки таблиц — 56 px (без миниатюры) и до 88 px (со структурой); отступы ячеек 12×16 px.
- Высота контролов — 36 px; компактных (в таблице) — 32 px.
- Формы — сетка колонок с зазором 12–16 px; подпись над полем с отступом 6 px.
- Максимальная ширина контента не ограничивается: приложение занимает окно целиком.

```yaml
spacing:
  xs: 4px
  sm: 8px
  md: 12px
  lg: 16px
  xl: 24px
  xxl: 32px
  page: 24px
  card: 20px
  gutter: 16px
  control-height: 36px
  control-height-sm: 32px
  row-height: 56px
```

### Адаптивность

- **≥768 px** — две панели: список `320 px` и редактор `minmax(0, 1fr)`, зазор 16 px. Список закреплён (`sticky`) и скроллится отдельно.
- **<768 px** — одна панель. Сначала список; тап по карточке или «+ Новый опыт» открывает редактор, список скрывается. В шапке редактора — кнопка «← Назад к списку», действия «Сохранить / Дублировать / Удалить» складываются в две строки, шапка с сохранением закреплена сверху.
- Внешние отступы на телефоне — 16 px, внутри карточек — 16 px вместо 20 px. Подзаголовок, имя пользователя и счётчик записей в шапке на телефоне скрываются: остаются логотип, тема и «Выйти» (иконка с `aria-label`).
- Таблица реагентов на телефоне прокручивается **внутри карточки** по горизонтали; страница вбок не скроллится. Ширина таблицы не должна задавать ширину документа.
- Модальные окна занимают `min(92vw, 460px)` и ограничены по высоте `calc(100dvh - 2rem)` со скроллом внутри.

## Elevation & Depth

Глубина почти отсутствует — это принципиально. Иерархия строится тремя средствами: подложкой (`#F6F7F9`), белыми карточками с рамкой `1px solid #E6E9EE` и тонкими разделителями `#EEF1F5` внутри карточек.

Тень допускается только одна — для всплывающих слоёв (модальное окно просмотра структуры, тосты): `0 8px 24px rgba(16, 24, 40, 0.12)`. У карточек и кнопок теней нет; hover выражается сменой фона или цвета рамки.

## Motion

Анимация поддерживает ощущение отзывчивости, но не задерживает работу. Всё — короткое, с `ease-out`, без бесконечных циклов, параллакса и «прыгающих» layout-сдвигов.

- **Карточки дашборда:** появление `opacity 0→1` + `y 8→0`, stagger 45 мс на карточку; смена страницы — fade 100 мс, затем новый stagger.
- **Модальные окна:** overlay `opacity 0→1` за 160 мс; контент `opacity 0→1` + `scale 0.96→1` за 180 мс; закрытие — те же значения в обратном порядке. Анимация общая для `DialogContent`.
- **Тема:** 240 мс на интерполяцию `background-color`, `border-color`, `color`, `fill`, `stroke`; иконка солнца/луны поворачивается на 45° и меняется за 140 мс.
- **Ограничения:** не анимировать таблицы, ввод текста и графики; не использовать пружины с заметным overshoot; не блокировать клики дольше 200 мс.
- **Reduce motion:** при `prefers-reduced-motion: reduce` трансформации и stagger отключаются (`MotionConfig reducedMotion="user"`, CSS-переход темы 0.01 мс). Содержимое остаётся доступным без анимации.
- Длительности живут в компонентах (`motion`) и в `index.css`; сторонние тайминги не вводить.

## Shapes

Геометрия спокойная: прямые углы скруглены умеренно, без «пузырей».

- Карточки — 12 px; крупные контейнеры — 16 px.
- Поля ввода, кнопки, миниатюры — 8 px; компактные чипы — 6 px.
- Статусы, бейджи, сегменты фильтра — полное скругление (pill).
- Миниатюра 2D-структуры — квадрат 72×72 px со скруглением 8 px и рамкой 1 px, картинка вписана с полями 6 px.
- Пунктирные кнопки «+ добавить строку» — скругление 8 px, рамка `1px dashed {colors.primary-soft-strong}`.

```yaml
rounded:
  xs: 4px
  sm: 6px
  md: 8px
  lg: 12px
  xl: 16px
  full: 9999px
```

## Components

**Кнопки.** Главная — малиновая заливка, белый текст, 36 px высотой, 8 px радиус, иконка слева от текста при наличии. На экране одна главная кнопка (в редакторе — «Сохранить»). Вторичные — белые с рамкой `#D3D8DF`. Текстовые действия («+ Новый опыт», «Удалить все») — малиновый текст без фона. Иконка удаления строки — без фона, малиновая при hover. Disabled — прозрачность 50 %, курсор `not-allowed`.

**Поля ввода.** Подпись сверху 12 px / 600 серым. Поле 36 px, рамка `1px solid #D3D8DF`, фон белый, радиус 8 px, текст 14 px. Focus — рамка малиновая + кольцо `{colors.focus-ring}`. Ошибка — рамка `#C62828`, сообщение под полем 12 px красным. Read-only/вычисляемые значения — фон `#F4F6F8`, рамка прозрачная, текст вторичный. Единица измерения — селект внутри поля справа, без отдельной рамки.

**Таблицы.** Заголовок: uppercase 11 px, серый, без фона, снизу разделитель. Ячейки: 12×16 px, только горизонтальные разделители `#EEF1F5`, вертикальных линий нет. Hover строки — фон `#F4F6F8`. Пустое значение — «—» цветом `#A9B0B8`. Числовые колонки — по правому краю, табличные цифры. Первая колонка — номер строки и маркер перетаскивания; последняя — иконка корзины.

**Статусы и чипы.** Бейдж статуса — pill, 11 px / 600: «Черновик» — серый на `#EEF1F5`; «В работе» — `#B26A00` на `#FDF1E0`; «Завершён» — `#1F7A4D` на `#E7F4EC`. Чип формулы — фон `#F4F6F8`, радиус 6 px, текст 13 px / 600. Метка катализатора — «cat.» 10 px / 700 uppercase серым.

**Сегментированный фильтр.** Контейнер — фон `#F4F6F8`, радиус 8 px, паддинг 3 px. Активный сегмент — белый фон, тень отсутствует, текст 600 малиновый; неактивный — серый.

**Карточки.** Белые, рамка 1 px, радиус 12 px, паддинг 20 px. Карточка в списке — кликабельная, hover меняет рамку на `#D3D8DF`, выбранная — фон `#FCE4EC` и малиновая рамка.

**Уведомления.** Тост в правом верхнем углу: иконка + текст 13 px, радиус 12 px, паддинг 12×16 px, без агрессивной тени. Warning — фон `#FDF1E0`, текст `#6B4A16`; Success — фон `#E7F4EC`, текст `#1E5B3C`. Закрытие — иконка «×» справа.

```yaml
components:
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.on-primary}"
    rounded: "{rounded.md}"
    padding: "{spacing.md}"
    height: "{spacing.control-height}"
    typography: "{typography.body}"
  button-primary-hover:
    backgroundColor: "{colors.primary-hover}"
  button-primary-active:
    backgroundColor: "{colors.primary-active}"
  button-secondary:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.text-primary}"
    borderColor: "{colors.border-strong}"
    rounded: "{rounded.md}"
    height: "{spacing.control-height}"
  button-secondary-hover:
    backgroundColor: "{colors.surface-muted}"
  button-text:
    backgroundColor: transparent
    textColor: "{colors.primary}"
    typography: "{typography.body}"
  button-icon-danger:
    backgroundColor: transparent
    textColor: "{colors.primary}"
    rounded: "{rounded.sm}"
  input:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.text-primary}"
    borderColor: "{colors.border-strong}"
    rounded: "{rounded.md}"
    height: "{spacing.control-height}"
    padding: "{spacing.md}"
    typography: "{typography.body}"
  input-focus:
    borderColor: "{colors.primary}"
    outlineColor: "{colors.focus-ring}"
  input-error:
    borderColor: "{colors.danger}"
  input-readonly:
    backgroundColor: "{colors.surface-muted}"
    textColor: "{colors.text-secondary}"
    borderColor: transparent
  card:
    backgroundColor: "{colors.surface}"
    borderColor: "{colors.border}"
    rounded: "{rounded.lg}"
    padding: "{spacing.card}"
  card-selected:
    backgroundColor: "{colors.primary-soft}"
    borderColor: "{colors.primary}"
  table-header-cell:
    textColor: "{colors.text-muted}"
    typography: "{typography.label-caps}"
    padding: "{spacing.md}"
  table-cell:
    textColor: "{colors.text-primary}"
    typography: "{typography.body}"
    padding: "{spacing.md}"
  table-row-hover:
    backgroundColor: "{colors.surface-muted}"
  badge-draft:
    backgroundColor: "{colors.surface-muted}"
    textColor: "{colors.text-secondary}"
    rounded: "{rounded.full}"
    typography: "{typography.label-caps}"
  badge-in-progress:
    backgroundColor: "{colors.warning-soft}"
    textColor: "{colors.warning}"
    rounded: "{rounded.full}"
  badge-done:
    backgroundColor: "{colors.success-soft}"
    textColor: "{colors.success}"
    rounded: "{rounded.full}"
  chip-formula:
    backgroundColor: "{colors.surface-muted}"
    textColor: "{colors.text-primary}"
    rounded: "{rounded.sm}"
    typography: "{typography.data}"
  segmented-active:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.primary}"
    rounded: "{rounded.sm}"
  banner-warning:
    backgroundColor: "{colors.warning-soft}"
    textColor: "{colors.warning}"
    rounded: "{rounded.lg}"
  banner-success:
    backgroundColor: "{colors.success-soft}"
    textColor: "{colors.success}"
    rounded: "{rounded.lg}"
```

**Графики.** Диаграммы дашборда строятся на Recharts и используют те же токены: круговая — цвета статусов (`muted-foreground` / `warning` / `success`), столбцы — `primary`, сетка — `divider`, подписи осей — `muted-foreground` 10–11 px, скругление столбцов 4 px сверху. Тултип — карточка с рамкой, радиус 8 px, тень `float`. Анимация отключена, чтобы не мешать чтению.

## Do's and Don'ts

- **Do** держать на экране одну залитую малиновую кнопку — главное действие.
- **Do** разделять блоки рамкой и отступами, а не тенью.
- **Do** выравнивать числа по правому краю и включать табличные цифры.
- **Do** показывать пустое значение как «—», а не пустую ячейку.
- **Do** сохранять контраст не ниже 4.5:1: белый текст на `#C2185B` даёт ≈5.9:1, `#5F6B7A` на белом — ≈5.6:1.
- **Don't** использовать малиновый для ошибок — ошибки только `#C62828`.
- **Don't** делать заливку у иконочных кнопок и у «Удалить» — это текстовое действие.
- **Don't** смешивать скругления: карточки 12 px, контролы 8 px, бейджи pill.
- **Don't** переносить из референса несуществующие функции (схемы реакций, ЯМР, вкладки аналитики, каталог) — только визуальный язык.
- **Don't** ставить больше двух начертаний шрифта в одном блоке.

## Применение к экранам ELN

- **Левая панель:** заголовок «Эксперименты» 15 px / 600, кнопка «+ Новый опыт» на всю ширину, поле поиска 36 px, сегментированный фильтр, карточки-кнопки 12 px радиусом.
- **Правая панель:** заголовок записи и бейдж статуса в шапке карточки, действия справа («Сохранить» — единственная главная кнопка), секции «Условия», «Реагенты», «Ход эксперимента», «Вывод» с uppercase-подписями.
- **Таблица реагентов:** колонки «Структура» (72 px миниатюра), «Формула», «CAS», «Масса», «M», «n» (read-only, табличные цифры), строка-катализатор приглушена и помечена «cat.».
- **Состояния:** пустой список — серый текст по центру карточки; ошибка валидации — красная рамка поля и сообщение под ним; успешное сохранение — зелёный тост.
