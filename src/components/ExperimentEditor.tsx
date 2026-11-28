import type { ReactNode } from 'react';
import {
  ArrowLeft,
  Calculator,
  ClipboardList,
  Copy,
  Eye,
  FlaskConical,
  NotebookPen,
  Paperclip,
  Thermometer,
  Users,
  type LucideIcon,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { summarizeYield } from '../calculations';
import { createProduct, MAX_REAGENTS } from '../factory';
import { formatDateTime } from '../format';
import { numberToString, toNumberOrNull } from '../inputs';
import { isViewer } from '../permissions';
import type { AttachmentMeta, Experiment, Product, Reagent, Status } from '../types';
import type { ValidationErrors } from '../validation';
import Attachments from './Attachments';
import ProductFields from './ProductFields';
import ReagentTable from './ReagentTable';
import SharedBadge from './SharedBadge';
import StatusBadge, { STATUS_OPTIONS } from './StatusBadge';

interface Props {
  draft: Experiment;
  dirty: boolean;
  saving: boolean;
  /** Текущий пользователь — владелец записи (а не соавтор). */
  isOwner: boolean;
  /** У несохранённой записи нет experiment_id — файлы прикреплять нельзя. */
  attachmentsDisabled: boolean;
  errors: ValidationErrors;
  onChange: (patch: Partial<Experiment>) => void;
  onReagentChange: (id: string, patch: Partial<Reagent>) => void;
  onAddReagent: () => void;
  onRemoveReagent: (id: string) => void;
  onReorderReagents: (fromId: string, toId: string) => void;
  onProductChange: (patch: Partial<Product>) => void;
  onAddAttachment: (meta: AttachmentMeta, blob: Blob) => Promise<void>;
  onRemoveAttachment: (id: string) => Promise<void>;
  onAddProductAttachment: (meta: AttachmentMeta, blob: Blob) => Promise<void>;
  onRemoveProductAttachment: (id: string) => Promise<void>;
  onDuplicate: () => void;
  onShare: () => void;
  /** У несохранённой записи нет id — приглашение недоступно. */
  shareDisabled: boolean;
  onSave: () => void;
  onDelete: () => void;
  /** Возврат к списку на телефоне; на десктопе кнопка скрыта. */
  onBack: () => void;
}

function SectionCard({
  icon: Icon,
  title,
  children,
}: {
  icon: LucideIcon;
  title: string;
  children: ReactNode;
}) {
  return (
    <section className="min-w-0 rounded-lg border border-border bg-card">
      <header className="flex items-center gap-2 border-b border-divider px-4 py-3 sm:px-5">
        <Icon className="size-4 text-primary" aria-hidden="true" />
        <h3 className="text-[15px] leading-snug font-semibold">{title}</h3>
      </header>
      <div className="min-w-0 px-4 py-4 sm:px-5">{children}</div>
    </section>
  );
}

export default function ExperimentEditor({
  draft,
  dirty,
  saving,
  isOwner,
  attachmentsDisabled,
  errors,
  onChange,
  onReagentChange,
  onAddReagent,
  onRemoveReagent,
  onReorderReagents,
  onProductChange,
  onAddAttachment,
  onRemoveAttachment,
  onAddProductAttachment,
  onRemoveProductAttachment,
  onDuplicate,
  onShare,
  shareDisabled,
  onSave,
  onDelete,
  onBack,
}: Props) {
  const statusValue = STATUS_OPTIONS.some((option) => option.value === draft.status)
    ? draft.status
    : 'draft';

  // Владелец всегда может управлять записью, даже если в старых данных
  // isShared/sharedRole оказались устаревшими. Viewer определяется только
  // для соавтора.
  const readOnly = !isOwner && isViewer(draft);
  const canManage = isOwner && !readOnly;

  const product = draft.product ?? createProduct();
  const { limiting, theoreticalG, percent } = summarizeYield(draft.reagents, draft.product);
  const yieldInvalid = percent !== null && percent > 100;

  return (
    <form
      className="flex min-w-0 flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        if (!readOnly) onSave();
      }}
    >
      <section className="sticky top-0 z-20 rounded-lg border border-border bg-card md:static">
        <div className="flex flex-col gap-3 px-4 py-3.5 sm:px-5 md:flex-row md:items-center md:justify-between">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="-ml-2 shrink-0 md:hidden"
              onClick={onBack}
              aria-label="Назад к списку"
              title="Назад к списку"
            >
              <ArrowLeft />
            </Button>
            <h2 className="text-[15px] font-semibold">Запись</h2>
            <StatusBadge status={draft.status} />
            {!isOwner && <SharedBadge experiment={draft} />}
            {dirty && <span className="text-xs font-semibold text-warning">● не сохранено</span>}
          </div>
          <div className="grid grid-cols-2 gap-2 md:flex md:flex-wrap md:items-center">
            {!readOnly && (
              <Button
                type="submit"
                className="col-span-2 md:col-span-1"
                disabled={yieldInvalid || saving}
                title={
                  yieldInvalid
                    ? 'Выход больше 100% — исправьте массы, чтобы сохранить запись'
                    : undefined
                }
              >
                {saving ? 'Сохраняю…' : 'Сохранить'}
              </Button>
            )}
            {canManage && (
              <Button
                type="button"
                variant="secondary"
                disabled={saving || shareDisabled}
                onClick={onShare}
                title={
                  shareDisabled
                    ? 'Сначала сохраните запись, затем приглашайте коллег'
                    : 'Пригласить коллегу по email'
                }
              >
                <Users />
                Поделиться
              </Button>
            )}
            <Button
              type="button"
              variant="secondary"
              className={
                !isOwner || readOnly ? 'col-span-2 md:col-span-1' : undefined
              }
              disabled={saving}
              onClick={onDuplicate}
              title="Создать копию записи"
            >
              <Copy />
              Дублировать
            </Button>
            {canManage && (
              <Button
                type="button"
                variant="danger"
                className="col-span-2 md:col-span-1"
                disabled={saving}
                onClick={onDelete}
              >
                Удалить
              </Button>
            )}
          </div>
        </div>

        {!isOwner && !readOnly && (
          <p className="border-t border-divider px-4 py-2.5 text-xs text-muted-foreground sm:px-5">
            Запись коллеги: вы можете её редактировать. Удалить запись или пригласить
            соавторов может только владелец.
          </p>
        )}
      </section>

      {readOnly && (
        <div
          role="status"
          className="flex items-start gap-2 rounded-lg border border-primary/30 bg-primary-soft px-4 py-3 text-[13px] text-primary"
        >
          <Eye className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <p>У вас режим просмотра. Запись доступна только для чтения.</p>
        </div>
      )}

      <SectionCard icon={ClipboardList} title="Основное">
        <div className="grid gap-3 md:grid-cols-[minmax(0,2fr)_minmax(150px,1fr)_minmax(150px,1fr)]">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="experiment-title">Название *</Label>
            <Input
              id="experiment-title"
              type="text"
              value={draft.title}
              placeholder="Синтез аспирина"
              disabled={readOnly}
              aria-invalid={Boolean(errors.title)}
              onChange={(event) => onChange({ title: event.target.value })}
            />
            {errors.title && <p className="text-xs text-danger">{errors.title}</p>}
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="experiment-date">Дата опыта *</Label>
            <Input
              id="experiment-date"
              type="date"
              className="w-full min-w-0"
              value={draft.date}
              disabled={readOnly}
              aria-invalid={Boolean(errors.date)}
              onChange={(event) => onChange({ date: event.target.value })}
            />
            {errors.date && <p className="text-xs text-danger">{errors.date}</p>}
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="experiment-status">Статус</Label>
            <Select
              value={statusValue}
              onValueChange={(value) => onChange({ status: value as Status })}
              disabled={readOnly}
            >
              <SelectTrigger id="experiment-status">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {STATUS_OPTIONS.map((option) => (
                  <SelectItem key={option.value} value={option.value}>
                    {option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
      </SectionCard>

      <SectionCard icon={Thermometer} title="Условия">
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="experiment-temperature">Температура, °C</Label>
            <Input
              id="experiment-temperature"
              type="number"
              className="tabular-nums"
              step="any"
              inputMode="decimal"
              placeholder="25"
              value={numberToString(draft.temperatureC)}
              disabled={readOnly}
              aria-invalid={Boolean(errors.temperature)}
              onChange={(event) => onChange({ temperatureC: toNumberOrNull(event.target.value) })}
            />
            {errors.temperature && <p className="text-xs text-danger">{errors.temperature}</p>}
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="experiment-duration">Время</Label>
            <Input
              id="experiment-duration"
              type="text"
              value={draft.durationNote}
              placeholder="2 ч"
              disabled={readOnly}
              onChange={(event) => onChange({ durationNote: event.target.value })}
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="experiment-solvent">Растворитель</Label>
            <Input
              id="experiment-solvent"
              type="text"
              value={draft.solvent}
              placeholder="EtOH"
              disabled={readOnly}
              onChange={(event) => onChange({ solvent: event.target.value })}
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="experiment-atmosphere">Атмосфера / оборудование</Label>
            <Input
              id="experiment-atmosphere"
              type="text"
              value={draft.atmosphere}
              placeholder="Ar, колба 100 мл"
              disabled={readOnly}
              onChange={(event) => onChange({ atmosphere: event.target.value })}
            />
          </div>
        </div>
      </SectionCard>

      <SectionCard icon={FlaskConical} title="Реагенты">
        <ReagentTable
          reagents={draft.reagents}
          errors={errors}
          canAdd={draft.reagents.length < MAX_REAGENTS}
          limitingId={limiting?.id ?? null}
          readOnly={readOnly}
          onChange={onReagentChange}
          onAdd={onAddReagent}
          onRemove={onRemoveReagent}
          onReorder={onReorderReagents}
        />
      </SectionCard>

      <SectionCard icon={Calculator} title="Результаты и выход">
        <ProductFields
          product={product}
          limiting={limiting}
          theoreticalG={theoreticalG}
          percent={percent}
          errors={errors}
          attachmentsDisabled={attachmentsDisabled}
          readOnly={readOnly}
          onChange={onProductChange}
          onAddProductAttachment={onAddProductAttachment}
          onRemoveProductAttachment={onRemoveProductAttachment}
        />
      </SectionCard>

      <SectionCard icon={NotebookPen} title="Ход эксперимента и вывод">
        <div className="flex flex-col gap-3">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="experiment-observations">Ход эксперимента</Label>
            <Textarea
              id="experiment-observations"
              rows={4}
              value={draft.observations}
              placeholder="Что наблюдали: цвет, осадок, выделение газа…"
              aria-label="Ход эксперимента"
              disabled={readOnly}
              onChange={(event) => onChange({ observations: event.target.value })}
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="experiment-conclusion">Вывод</Label>
            <Textarea
              id="experiment-conclusion"
              rows={3}
              value={draft.conclusion}
              placeholder="Итог опыта, масса продукта, замечания…"
              aria-label="Вывод"
              disabled={readOnly}
              onChange={(event) => onChange({ conclusion: event.target.value })}
            />
          </div>
        </div>
      </SectionCard>

      <SectionCard icon={Paperclip} title="Файлы эксперимента">
        <Attachments
          attachments={draft.attachments}
          disabled={attachmentsDisabled}
          readOnly={readOnly}
          onAdd={onAddAttachment}
          onRemove={onRemoveAttachment}
        />
      </SectionCard>

      <p className="flex flex-wrap gap-5 px-1 text-xs text-muted-foreground">
        <span>Создано: {formatDateTime(draft.createdAt)}</span>
        <span>Изменено: {formatDateTime(draft.updatedAt)}</span>
      </p>
    </form>
  );
}
