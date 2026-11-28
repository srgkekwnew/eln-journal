import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { LogOut, Moon, Sun } from 'lucide-react';
import Dashboard from './components/Dashboard';
import ExperimentEditor from './components/ExperimentEditor';
import ExperimentList from './components/ExperimentList';
import LoginScreen from './components/LoginScreen';
import Logo from './components/Logo';
import ShareDialog from './components/ShareDialog';
import { Button } from './components/ui/button';
import {
  clearLegacyAuthKeys,
  getCurrentSession,
  onAuthChange,
  signOut,
  type Session,
} from './auth';
import { createExperiment, createProduct, createReagent, MAX_REAGENTS } from './factory';
import { copyAttachmentFile, deleteAttachment, uploadAttachment } from './files';
import { duplicateExperiment } from './duplicate';
import { canLeaveExperiment } from './navigation';
import { isViewer } from './permissions';
import { filterExperiments } from './search';
import {
  createExperiment as createExperimentRecord,
  deleteExperiment as deleteExperimentRecord,
  ensureProduct,
  loadExperiments,
  updateExperiment as updateExperimentRecord,
} from './storage';
import { isSupabaseConfigured, SUPABASE_CONFIG_ERROR } from './supabase';
import {
  applyTheme,
  resolveInitialTheme,
  startThemeTransition,
  storeTheme,
  toggleTheme,
  type Theme,
} from './theme';
import type { AttachmentMeta, Experiment, Product, Reagent, StatusFilter } from './types';
import { hasErrors, validateExperiment, type ValidationErrors } from './validation';
import { useIsMobile } from './viewport';

function cloneExperiment(experiment: Experiment): Experiment {
  return {
    ...experiment,
    reagents: experiment.reagents.map((reagent) => ({ ...reagent })),
    attachments: experiment.attachments.map((attachment) => ({ ...attachment })),
  };
}

function upsert(experiments: Experiment[], next: Experiment): Experiment[] {
  const index = experiments.findIndex((experiment) => experiment.id === next.id);
  if (index === -1) return [...experiments, next];
  const copy = [...experiments];
  copy[index] = next;
  return copy;
}

function LoadingScreen({ message }: { message: string }) {
  return (
    <div className="flex min-h-full items-center justify-center px-4 py-10">
      <div className="w-full max-w-md rounded-lg border border-border bg-card p-8 text-center">
        <p className="text-[15px] font-semibold">{message}</p>
        <p className="mt-2 text-[13px] text-muted-foreground">Это займёт пару секунд.</p>
      </div>
    </div>
  );
}

function ConfigErrorScreen({ message }: { message: string }) {
  return (
    <div className="flex min-h-full items-center justify-center px-4 py-10">
      <div className="w-full max-w-lg rounded-lg border border-border bg-card p-8">
        <h1 className="text-[18px] font-semibold">Не удалось подключиться к Supabase</h1>
        <p className="mt-2 text-[13px] text-muted-foreground">{message}</p>
        <pre className="mt-4 overflow-auto rounded-md bg-muted p-3 text-xs text-muted-foreground">
          {`VITE_SUPABASE_URL=https://<project>.supabase.co
VITE_SUPABASE_ANON_KEY=<publishable key>`}
        </pre>
        <Button type="button" className="mt-5" onClick={() => window.location.reload()}>
          Перезагрузить страницу
        </Button>
      </div>
    </div>
  );
}

export default function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [configError, setConfigError] = useState<string | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);

  const [theme, setTheme] = useState<Theme>(() =>
    typeof window === 'undefined'
      ? 'light'
      : resolveInitialTheme(
          window.localStorage,
          window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false,
        ),
  );
  const [experiments, setExperiments] = useState<Experiment[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  const [draft, setDraft] = useState<Experiment | null>(null);
  const [dirty, setDirty] = useState(false);
  const [errors, setErrors] = useState<ValidationErrors>({});
  const [storageError, setStorageError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [mobileView, setMobileView] = useState<'list' | 'editor'>('list');
  const [shareOpen, setShareOpen] = useState(false);
  const isMobile = useIsMobile();
  const themeTransition = useRef<(() => void) | null>(null);

  // Проверяем конфигурацию, восстанавливаем сессию и подписываемся на вход/выход.
  useEffect(() => {
    clearLegacyAuthKeys();

    if (!isSupabaseConfigured()) {
      setConfigError(SUPABASE_CONFIG_ERROR);
      setAuthReady(true);
      return;
    }

    let active = true;
    let unsubscribe: (() => void) | null = null;

    try {
      unsubscribe = onAuthChange((next) => {
        if (!active) return;
        setSession(next);
        if (next) setAuthError(null);
      });
    } catch (error) {
      setConfigError(error instanceof Error ? error.message : SUPABASE_CONFIG_ERROR);
      setAuthReady(true);
      return;
    }

    void getCurrentSession()
      .then((result) => {
        if (!active) return;
        if (result.session) setSession(result.session);
        if (result.error) setAuthError(result.error);
        setAuthReady(true);
      })
      .catch((error) => {
        if (!active) return;
        setConfigError(error instanceof Error ? error.message : SUPABASE_CONFIG_ERROR);
        setAuthReady(true);
      });

    return () => {
      active = false;
      unsubscribe?.();
    };
  }, []);

  // Загружаем записи только текущего пользователя.
  useEffect(() => {
    if (!session) {
      setExperiments([]);
      setDraft(null);
      setDirty(false);
      setErrors({});
      setMobileView('list');
      return;
    }

    let active = true;
    setDraft(null);
    setDirty(false);
    setErrors({});
    setLoading(true);
    setStorageError(null);

    void loadExperiments(session.userId).then((result) => {
      if (!active) return;
      setExperiments(result.experiments);
      setStorageError(result.error);
      setLoading(false);
    });

    return () => {
      active = false;
    };
  }, [session?.userId]);

  // При размонтировании не оставляем класс плавного перехода на <html>.
  useEffect(
    () => () => {
      themeTransition.current?.();
    },
    [],
  );

  // Диалог «Поделиться» относится к конкретной записи: при переключении
  // и закрытии редактора его нужно закрыть.
  useEffect(() => {
    setShareOpen(false);
  }, [draft?.id]);

  const visibleExperiments = useMemo(
    () => filterExperiments(experiments, query, statusFilter),
    [experiments, query, statusFilter],
  );

  const isPersisted = Boolean(draft && experiments.some((experiment) => experiment.id === draft.id));

  function handleLogin(next: Session) {
    setSession(next);
    setAuthError(null);
    setStorageError(null);
    setMobileView('list');
  }

  function handleToggleTheme() {
    // Класс на <html> включает CSS-переход токенов; таймер снимает его,
    // чтобы обычные hover-эффекты оставались быстрыми.
    themeTransition.current?.();
    themeTransition.current = startThemeTransition(document.documentElement);

    const next = toggleTheme(theme);
    setTheme(next);
    applyTheme(next);
    storeTheme(window.localStorage, next);
  }

  async function handleLogout() {
    if (dirty && !window.confirm('В записи есть несохранённые изменения. Выйти?')) return;
    const error = await signOut();
    if (error) {
      setStorageError(error);
      return;
    }
    setSession(null);
    setAuthError(null);
    setDraft(null);
    setDirty(false);
    setErrors({});
    setMobileView('list');
  }

  function confirmDiscard(): boolean {
    if (!dirty) return true;
    return window.confirm('В текущей записи есть несохранённые изменения. Отменить их?');
  }

  function handleLogoClick() {
    if (draft) {
      if (!canLeaveExperiment(dirty, (message) => window.confirm(message))) return;
      setDraft(null);
      setDirty(false);
      setErrors({});
    }
    setMobileView('list');
  }

  function openExperiment(id: string) {
    // Повторный клик по уже открытой записи не сбрасывает несохранённые правки.
    if (draft?.id === id) {
      setMobileView('editor');
      return;
    }
    if (!confirmDiscard()) return;
    const target = experiments.find((experiment) => experiment.id === id);
    if (!target) return;
    setDraft(cloneExperiment(target));
    setErrors({});
    setDirty(false);
    setMobileView('editor');
  }

  function startNew() {
    if (!confirmDiscard() || !session) return;
    setDraft(createExperiment(session.userId));
    setErrors({});
    setDirty(false);
    setMobileView('editor');
  }

  function patchDraft(patch: Partial<Experiment>) {
    if (!draft || isViewer(draft)) return;
    setDraft((current) => (current ? { ...current, ...patch } : current));
    setDirty(true);
  }

  function patchReagent(id: string, patch: Partial<Reagent>) {
    if (!draft || isViewer(draft)) return;
    setDraft((current) => {
      if (!current) return current;
      return {
        ...current,
        reagents: current.reagents.map((reagent) =>
          reagent.id === id ? { ...reagent, ...patch } : reagent,
        ),
      };
    });
    setDirty(true);
  }

  function addReagent() {
    if (!draft || isViewer(draft)) return;
    setDraft((current) => {
      if (!current || current.reagents.length >= MAX_REAGENTS) return current;
      return { ...current, reagents: [...current.reagents, createReagent()] };
    });
    setDirty(true);
  }

  function removeReagent(id: string) {
    if (!draft || isViewer(draft)) return;
    setDraft((current) => {
      if (!current) return current;
      return { ...current, reagents: current.reagents.filter((reagent) => reagent.id !== id) };
    });
    setDirty(true);
  }

  function reorderReagents(fromId: string, toId: string) {
    if (!draft || isViewer(draft)) return;
    setDraft((current) => {
      if (!current) return current;

      const from = current.reagents.findIndex((reagent) => reagent.id === fromId);
      const to = current.reagents.findIndex((reagent) => reagent.id === toId);
      if (from === -1 || to === -1 || from === to) return current;

      const next = [...current.reagents];
      const [moved] = next.splice(from, 1);
      next.splice(to, 0, moved);
      return { ...current, reagents: next };
    });
    setDirty(true);
  }

  function patchProduct(patch: Partial<Product>) {
    if (!draft || isViewer(draft)) return;
    setDraft((current) =>
      current
        ? { ...current, product: { ...(current.product ?? createProduct()), ...patch } }
        : current,
    );
    setDirty(true);
  }

  async function addAttachment(meta: AttachmentMeta, blob: Blob) {
    if (!draft) return;
    if (isViewer(draft)) throw new Error('У вас режим просмотра: файлы можно только скачать');
    if (!session) throw new Error('Нет активной сессии');
    if (!isPersisted) throw new Error('Сначала сохраните запись, затем прикрепляйте файлы');

    const draftId = draft.id;
    const created = await uploadAttachment({
      ownerId: draft.ownerId || session.userId,
      experimentId: draftId,
      productId: null,
      scope: 'experiment',
      meta,
      file: blob,
    });

    setDraft((current) =>
      current && current.id === draftId
        ? { ...current, attachments: [...current.attachments, created] }
        : current,
    );
    setDirty(true);
  }

  async function removeAttachment(id: string) {
    if (!draft || isViewer(draft)) return;
    const target = draft.attachments.find((attachment) => attachment.id === id);
    if (!target) return;

    const draftId = draft.id;
    await deleteAttachment(target);
    setDraft((current) =>
      current && current.id === draftId
        ? { ...current, attachments: current.attachments.filter((item) => item.id !== id) }
        : current,
    );
    setDirty(true);
  }

  async function addProductAttachment(meta: AttachmentMeta, blob: Blob) {
    if (!draft) return;
    if (isViewer(draft)) throw new Error('У вас режим просмотра: файлы можно только скачать');
    if (!session) throw new Error('Нет активной сессии');
    if (!isPersisted) throw new Error('Сначала сохраните запись, затем прикрепляйте файлы');

    const draftId = draft.id;
    const ownerId = draft.ownerId || session.userId;
    const product = draft.product ?? createProduct();
    const ensured = await ensureProduct(draftId, ownerId, product);
    if (ensured.error || !ensured.id) {
      throw new Error(ensured.error ?? 'Не удалось сохранить продукт перед загрузкой файла');
    }

    const created = await uploadAttachment({
      ownerId,
      experimentId: draftId,
      productId: ensured.id,
      scope: 'product',
      meta,
      file: blob,
    });

    setDraft((current) => {
      if (!current || current.id !== draftId) return current;
      const currentProduct = current.product ?? product;
      return {
        ...current,
        product: {
          ...currentProduct,
          productAttachments: [...currentProduct.productAttachments, created],
        },
      };
    });
    setDirty(true);
  }

  async function removeProductAttachment(id: string) {
    if (!draft?.product || isViewer(draft)) return;
    const target = draft.product.productAttachments.find((attachment) => attachment.id === id);
    if (!target) return;

    const draftId = draft.id;
    await deleteAttachment(target);
    setDraft((current) => {
      if (!current?.product || current.id !== draftId) return current;
      return {
        ...current,
        product: {
          ...current.product,
          productAttachments: current.product.productAttachments.filter((item) => item.id !== id),
        },
      };
    });
    setDirty(true);
  }

  async function duplicate() {
    if (!draft || !session) return;

    const copy = duplicateExperiment(draft, session.userId);

    // Несохранённый черновик копируем локально: в базе его ещё нет.
    if (!isPersisted) {
      setDraft(copy);
      setErrors({});
      setDirty(true);
      return;
    }

    const pairs: Array<{
      source: AttachmentMeta;
      target: AttachmentMeta;
      scope: 'experiment' | 'product';
    }> = [];

    draft.attachments.forEach((source, index) => {
      const target = copy.attachments[index];
      if (target) pairs.push({ source, target, scope: 'experiment' });
    });
    (draft.product?.productAttachments ?? []).forEach((source, index) => {
      const target = copy.product?.productAttachments[index];
      if (target) pairs.push({ source, target, scope: 'product' });
    });

    let copyError: string | null = null;
    for (const pair of pairs) {
      try {
        const path = await copyAttachmentFile({
          ownerId: session.userId,
          experimentId: copy.id,
          source: pair.source,
          targetId: pair.target.id,
        });
        pair.target.storagePath = path;
      } catch (error) {
        copyError = error instanceof Error ? error.message : 'Не удалось скопировать файл';
        if (pair.scope === 'experiment') {
          copy.attachments = copy.attachments.filter((item) => item.id !== pair.target.id);
        } else if (copy.product) {
          copy.product.productAttachments = copy.product.productAttachments.filter(
            (item) => item.id !== pair.target.id,
          );
        }
      }
    }

    setSaving(true);
    const result = await createExperimentRecord(session.userId, copy);
    setSaving(false);

    if (result.error || !result.experiment) {
      setStorageError(result.error ?? 'Не удалось создать копию записи');
      return;
    }

    setExperiments((current) => upsert(current, result.experiment as Experiment));
    setDraft(result.experiment);
    setErrors({});
    setDirty(false);
    setStorageError(
      copyError ? `Копия создана, но не все файлы скопированы: ${copyError}` : null,
    );
  }

  async function save() {
    if (!draft || !session || saving) return;
    if (isViewer(draft)) {
      setStorageError('У вас режим просмотра. Запись доступна только для чтения');
      return;
    }

    const nextErrors = validateExperiment(draft);
    setErrors(nextErrors);
    if (hasErrors(nextErrors)) return;

    const savedDraft: Experiment = {
      ...draft,
      title: draft.title.trim(),
      updatedAt: new Date().toISOString(),
    };

    setSaving(true);
    setStorageError(null);

    const result = isPersisted
      ? await updateExperimentRecord(session.userId, savedDraft)
      : await createExperimentRecord(session.userId, savedDraft);

    setSaving(false);

    if (result.error || !result.experiment) {
      setStorageError(result.error ?? 'Не удалось сохранить запись');
      return;
    }

    setExperiments((current) => upsert(current, result.experiment as Experiment));
    setDraft(result.experiment);
    setDirty(false);
    setErrors({});
  }

  async function remove() {
    if (!draft || !session) return;
    if (isViewer(draft)) {
      setStorageError('У вас режим просмотра. Запись доступна только для чтения');
      return;
    }
    if (draft.ownerId !== session.userId) {
      setStorageError('Удалить запись может только владелец');
      return;
    }

    const confirmed = window.confirm('Удалить запись? Действие необратимо.');
    if (!confirmed) return;

    if (!isPersisted) {
      setDraft(null);
      setDirty(false);
      setErrors({});
      setMobileView('list');
      return;
    }

    setSaving(true);
    const result = await deleteExperimentRecord(session.userId, draft.id);
    setSaving(false);

    if (result.error) {
      setStorageError(result.error);
      return;
    }

    setExperiments((current) => current.filter((experiment) => experiment.id !== draft.id));
    setDraft(null);
    setDirty(false);
    setErrors({});
    setStorageError(null);
    setMobileView('list');
  }

  if (configError) {
    return <ConfigErrorScreen message={configError} />;
  }

  if (!authReady) {
    return <LoadingScreen message="Проверяю сессию…" />;
  }

  if (!session) {
    return <LoginScreen onLogin={handleLogin} initialError={authError} />;
  }

  // Владелец определяется по ownerId, а не по isShared: так кнопка
  // «Поделиться» не пропадает из-за устаревшего флага в старых данных.
  const draftIsOwner = Boolean(draft && draft.ownerId === session.userId);

  const listPanel = (
    <ExperimentList
      experiments={visibleExperiments}
      totalCount={experiments.length}
      selectedId={draft?.id ?? null}
      query={query}
      statusFilter={statusFilter}
      onQueryChange={setQuery}
      onStatusFilterChange={setStatusFilter}
      onSelect={openExperiment}
      onCreate={startNew}
    />
  );

  const editorPanel = draft ? (
    <ExperimentEditor
      draft={draft}
      dirty={dirty}
      saving={saving}
      isOwner={draftIsOwner}
      attachmentsDisabled={!isPersisted}
      errors={errors}
      onChange={patchDraft}
      onReagentChange={patchReagent}
      onAddReagent={addReagent}
      onRemoveReagent={removeReagent}
      onReorderReagents={reorderReagents}
      onProductChange={patchProduct}
      onAddAttachment={addAttachment}
      onRemoveAttachment={removeAttachment}
      onAddProductAttachment={addProductAttachment}
      onRemoveProductAttachment={removeProductAttachment}
      onDuplicate={() => void duplicate()}
      onShare={() => setShareOpen(true)}
      shareDisabled={!isPersisted}
      onSave={() => void save()}
      onDelete={() => void remove()}
      onBack={handleLogoClick}
    />
  ) : null;

  const showMobileEditor = mobileView === 'editor' && editorPanel !== null;

  return (
    <div className="min-h-full px-4 py-4 sm:px-6 sm:py-5">
      <header className="mb-3 flex items-start justify-between gap-3 sm:mb-4">
        <div className="min-w-0">
          <h1 className="sr-only">LabProb — электронный лабораторный журнал</h1>
          <Logo onClick={handleLogoClick} />
          <p className="mt-1 hidden text-[13px] text-muted-foreground sm:block">
            Электронный лабораторный журнал
          </p>
        </div>

        <div className="flex shrink-0 flex-wrap items-center justify-end gap-1.5 sm:gap-2">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label={theme === 'dark' ? 'Включить светлую тему' : 'Включить тёмную тему'}
            title={theme === 'dark' ? 'Светлая тема' : 'Тёмная тема'}
            onClick={handleToggleTheme}
          >
            <AnimatePresence mode="wait" initial={false}>
              <motion.span
                key={theme}
                initial={{ opacity: 0, rotate: theme === 'dark' ? -45 : 45, scale: 0.9 }}
                animate={{ opacity: 1, rotate: 0, scale: 1 }}
                exit={{ opacity: 0, rotate: theme === 'dark' ? 45 : -45, scale: 0.9 }}
                transition={{ duration: 0.14 }}
                className="inline-flex items-center justify-center"
              >
                {theme === 'dark' ? <Sun /> : <Moon />}
              </motion.span>
            </AnimatePresence>
          </Button>
          <span
            className="hidden max-w-[10rem] items-center rounded-full border border-border bg-card px-3 py-1.5 text-[13px] font-medium sm:inline-flex"
            title={session.email}
          >
            <span className="truncate">{session.name}</span>
          </span>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            aria-label="Выйти"
            title="Выйти"
            onClick={() => void handleLogout()}
          >
            <LogOut />
            <span className="hidden sm:inline">Выйти</span>
          </Button>
          <div className="hidden items-baseline gap-1.5 rounded-full border border-border bg-card px-3.5 py-1.5 text-[13px] whitespace-nowrap text-muted-foreground sm:inline-flex">
            <strong className="text-base font-semibold tabular-nums text-foreground">
              {experiments.length}
            </strong>
            <span>{pluralize(experiments.length, ['запись', 'записи', 'записей'])}</span>
          </div>
        </div>
      </header>

      {storageError && (
        <div
          className="mb-4 rounded-lg border border-danger/30 bg-danger-soft px-3.5 py-2.5 text-[13px] text-danger"
          role="alert"
        >
          {storageError}
        </div>
      )}

      {loading ? (
        <LoadingScreen message="Загружаю журнал…" />
      ) : isMobile ? (
        <main className="min-w-0">{showMobileEditor ? editorPanel : listPanel}</main>
      ) : (
        <main className="grid min-w-0 items-start gap-4 md:grid-cols-[320px_minmax(0,1fr)]">
          {listPanel}
          {editorPanel ?? <Dashboard experiments={experiments} onOpen={openExperiment} />}
        </main>
      )}

      {draft && draftIsOwner && (
        <ShareDialog
          open={shareOpen}
          onOpenChange={setShareOpen}
          experimentId={draft.id}
        />
      )}
    </div>
  );
}

function pluralize(count: number, forms: [string, string, string]): string {
  const mod10 = count % 10;
  const mod100 = count % 100;
  if (mod10 === 1 && mod100 !== 11) return forms[0];
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return forms[1];
  return forms[2];
}
