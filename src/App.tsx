import { useEffect, useMemo, useState } from 'react';
import { LogOut, Moon, Sun } from 'lucide-react';
import Dashboard from './components/Dashboard';
import ExperimentEditor from './components/ExperimentEditor';
import ExperimentList from './components/ExperimentList';
import LoginScreen from './components/LoginScreen';
import { Button } from './components/ui/button';
import { clearSession, readSession, storeSession, type Session } from './auth';
import { createExperiment, createProduct, createReagent, MAX_REAGENTS } from './factory';
import { deleteFile, deleteFiles, getFile, pruneFiles, putFile } from './files';
import { duplicateExperiment } from './duplicate';
import { filterExperiments } from './search';
import { loadExperiments, saveExperiments } from './storage';
import { applyTheme, resolveInitialTheme, storeTheme, toggleTheme, type Theme } from './theme';
import type { AttachmentMeta, Experiment, Product, Reagent, StatusFilter } from './types';
import { hasErrors, validateExperiment, type ValidationErrors } from './validation';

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

export default function App() {
  const [session, setSession] = useState<Session | null>(() =>
    typeof window === 'undefined' ? null : readSession(window.localStorage),
  );
  const [theme, setTheme] = useState<Theme>(() =>
    typeof window === 'undefined'
      ? 'light'
      : resolveInitialTheme(
          window.localStorage,
          window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false,
        ),
  );
  const [experiments, setExperiments] = useState<Experiment[]>([]);
  const [draft, setDraft] = useState<Experiment | null>(null);
  const [dirty, setDirty] = useState(false);
  const [errors, setErrors] = useState<ValidationErrors>({});
  const [storageError, setStorageError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');

  useEffect(() => {
    const result = loadExperiments(window.localStorage);
    setExperiments(result.experiments);
    setStorageError(result.error);

    const usedIds = result.experiments.flatMap((experiment) => [
      ...experiment.attachments.map((attachment) => attachment.id),
      ...(experiment.product?.productAttachments ?? []).map((attachment) => attachment.id),
    ]);
    void pruneFiles(usedIds).catch(() => undefined);
  }, []);

  const visibleExperiments = useMemo(
    () => filterExperiments(experiments, query, statusFilter),
    [experiments, query, statusFilter],
  );

  function handleLogin(next: Session) {
    storeSession(window.localStorage, next);
    setSession(next);
  }

  function handleToggleTheme() {
    const next = toggleTheme(theme);
    setTheme(next);
    applyTheme(next);
    storeTheme(window.localStorage, next);
  }

  function handleLogout() {
    if (dirty && !window.confirm('В записи есть несохранённые изменения. Выйти?')) return;
    clearSession(window.localStorage);
    setSession(null);
    setDraft(null);
    setDirty(false);
    setErrors({});
  }

  function confirmDiscard(): boolean {
    if (!dirty) return true;
    return window.confirm('В текущей записи есть несохранённые изменения. Отменить их?');
  }

  function openExperiment(id: string) {
    if (draft?.id === id && !dirty) return;
    if (!confirmDiscard()) return;
    const target = experiments.find((experiment) => experiment.id === id);
    if (!target) return;
    setDraft(cloneExperiment(target));
    setErrors({});
    setDirty(false);
  }

  function startNew() {
    if (!confirmDiscard()) return;
    setDraft(createExperiment());
    setErrors({});
    setDirty(false);
  }

  function patchDraft(patch: Partial<Experiment>) {
    setDraft((current) => (current ? { ...current, ...patch } : current));
    setDirty(true);
  }

  function patchReagent(id: string, patch: Partial<Reagent>) {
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
    setDraft((current) => {
      if (!current || current.reagents.length >= MAX_REAGENTS) return current;
      return { ...current, reagents: [...current.reagents, createReagent()] };
    });
    setDirty(true);
  }

  function removeReagent(id: string) {
    setDraft((current) => {
      if (!current) return current;
      return { ...current, reagents: current.reagents.filter((reagent) => reagent.id !== id) };
    });
    setDirty(true);
  }

  function reorderReagents(fromId: string, toId: string) {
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
    setDraft((current) =>
      current
        ? { ...current, product: { ...(current.product ?? createProduct()), ...patch } }
        : current,
    );
    setDirty(true);
  }

  async function addAttachment(meta: AttachmentMeta, blob: Blob) {
    await putFile(meta.id, blob);
    setDraft((current) =>
      current ? { ...current, attachments: [...current.attachments, meta] } : current,
    );
    setDirty(true);
  }

  async function removeAttachment(id: string) {
    await deleteFile(id);
    setDraft((current) =>
      current
        ? { ...current, attachments: current.attachments.filter((item) => item.id !== id) }
        : current,
    );
    setDirty(true);
  }

  async function addProductAttachment(meta: AttachmentMeta, blob: Blob) {
    await putFile(meta.id, blob);
    setDraft((current) => {
      if (!current) return current;
      const product = current.product ?? createProduct();
      return {
        ...current,
        product: { ...product, productAttachments: [...product.productAttachments, meta] },
      };
    });
    setDirty(true);
  }

  async function removeProductAttachment(id: string) {
    await deleteFile(id);
    setDraft((current) => {
      if (!current?.product) return current;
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
    if (!draft) return;

    const copy = duplicateExperiment(draft);

    const pairs: Array<[string, string]> = [];
    draft.attachments.forEach((attachment, index) => {
      const target = copy.attachments[index];
      if (target) pairs.push([attachment.id, target.id]);
    });
    (draft.product?.productAttachments ?? []).forEach((attachment, index) => {
      const target = copy.product?.productAttachments[index];
      if (target) pairs.push([attachment.id, target.id]);
    });

    await Promise.all(
      pairs.map(async ([from, to]) => {
        try {
          const blob = await getFile(from);
          if (blob) await putFile(to, blob);
        } catch {
          /* файл не скопирован — запись всё равно создаём */
        }
      }),
    );

    setDraft(copy);
    setErrors({});
    setDirty(true);
  }

  function save() {
    if (!draft) return;

    const nextErrors = validateExperiment(draft);
    setErrors(nextErrors);
    if (hasErrors(nextErrors)) return;

    const saved: Experiment = {
      ...draft,
      title: draft.title.trim(),
      updatedAt: new Date().toISOString(),
    };

    const next = upsert(experiments, saved);
    setStorageError(saveExperiments(window.localStorage, next));
    setExperiments(next);
    setDraft(saved);
    setDirty(false);
  }

  function remove() {
    if (!draft) return;
    const confirmed = window.confirm('Удалить запись? Действие необратимо.');
    if (!confirmed) return;

    void deleteFiles([
      ...draft.attachments.map((attachment) => attachment.id),
      ...(draft.product?.productAttachments ?? []).map((attachment) => attachment.id),
    ]).catch(() => undefined);

    const next = experiments.filter((experiment) => experiment.id !== draft.id);
    setStorageError(saveExperiments(window.localStorage, next));
    setExperiments(next);
    setDraft(null);
    setDirty(false);
    setErrors({});
  }

  if (!session) {
    return <LoginScreen onLogin={handleLogin} />;
  }

  return (
    <div className="min-h-full px-4 py-5 sm:px-6">
      <header className="mb-4 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-[28px] leading-tight font-semibold tracking-tight">
            Лабораторный журнал
          </h1>
          <p className="mt-1 text-[13px] text-muted-foreground">
            Эксперименты хранятся локально в браузере — записи не покидают эту машину
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label={theme === 'dark' ? 'Включить светлую тему' : 'Включить тёмную тему'}
            title={theme === 'dark' ? 'Светлая тема' : 'Тёмная тема'}
            onClick={handleToggleTheme}
          >
            {theme === 'dark' ? <Sun /> : <Moon />}
          </Button>
          <span
            className="rounded-full border border-border bg-card px-3 py-1.5 text-[13px] font-medium"
            title={`Способ входа: ${session.method === 'google' ? 'внешний аккаунт' : session.method === 'email_code' ? 'код из письма' : 'почта и пароль'}`}
          >
            {session.user}
          </span>
          <Button type="button" variant="ghost" size="sm" onClick={handleLogout}>
            <LogOut />
            Выйти
          </Button>
          <div className="inline-flex items-baseline gap-1.5 rounded-full border border-border bg-card px-3.5 py-1.5 text-[13px] whitespace-nowrap text-muted-foreground">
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

      <main className="grid items-start gap-4 lg:grid-cols-[340px_minmax(0,1fr)]">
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

        {draft ? (
          <ExperimentEditor
            draft={draft}
            dirty={dirty}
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
            onDuplicate={duplicate}
            onSave={save}
            onDelete={remove}
          />
        ) : (
          <Dashboard experiments={experiments} onOpen={openExperiment} />
        )}
      </main>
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
