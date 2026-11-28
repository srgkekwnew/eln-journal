import { useState, type CSSProperties } from 'react';
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { FlaskConical, GripVertical, Plus, Search, Trash2 } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { formatAmount, molarAmount } from '../calculations';
import { fetchGhs, ghsSummary, pictogramProxyUrl, type GhsInfo } from '../ghs';
import { numberToString, toNumberOrNull } from '../inputs';
import { molarMassFromFormula } from '../molarMass';
import { isValidCas, lookupCompoundByCas, structureUrl } from '../pubchem';
import { cn } from '@/lib/utils';
import type { MassUnit, Reagent } from '../types';
import type { ValidationErrors } from '../validation';
import FormulaText from './FormulaText';
import StructureDialog from './StructureDialog';

interface Props {
  reagents: Reagent[];
  errors: ValidationErrors;
  canAdd: boolean;
  limitingId: string | null;
  /** Viewer: поля и действия только для чтения. */
  readOnly?: boolean;
  onChange: (id: string, patch: Partial<Reagent>) => void;
  onAdd: () => void;
  onRemove: (id: string) => void;
  onReorder: (fromId: string, toId: string) => void;
}

interface LookupState {
  status: 'loading' | 'ok' | 'not-found' | 'error';
  message?: string;
}

const MASS_UNITS: Array<{ value: MassUnit; label: string }> = [
  { value: 'g', label: 'г' },
  { value: 'mg', label: 'мг' },
  { value: 'kg', label: 'кг' },
];

const LOOKUP_TIMEOUT_MS = 8000;

export default function ReagentTable({
  reagents,
  errors,
  canAdd,
  limitingId,
  readOnly = false,
  onChange,
  onAdd,
  onRemove,
  onReorder,
}: Props) {
  const [lookups, setLookups] = useState<Record<string, LookupState>>({});
  const [autoMass, setAutoMass] = useState<Record<string, number>>({});
  const [ghs, setGhs] = useState<Record<string, GhsInfo>>({});
  const [preview, setPreview] = useState<{ cid: number; formula: string } | null>(null);
  const limiting = reagents.find((reagent) => reagent.id === limitingId) ?? null;

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  async function handleLookup(reagent: Reagent) {
    if (readOnly) return;
    if (!isValidCas(reagent.cas)) {
      setLookups((prev) => ({
        ...prev,
        [reagent.id]: { status: 'error', message: 'Проверьте формат CAS: например, 50-78-2' },
      }));
      return;
    }

    setLookups((prev) => ({ ...prev, [reagent.id]: { status: 'loading' } }));

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), LOOKUP_TIMEOUT_MS);

    const result = await lookupCompoundByCas(reagent.cas, controller.signal);
    clearTimeout(timer);

    if (result.status === 'ok') {
      onChange(reagent.id, {
        formula: result.compound.formula,
        molarMass: result.compound.molarMass,
        pubchemCid: result.compound.cid,
      });
      setLookups((prev) => ({
        ...prev,
        [reagent.id]: { status: 'ok', message: `PubChem: CID ${result.compound.cid}` },
      }));

      void fetchGhs(result.compound.cid).then((info) => {
        if (info) {
          setGhs((prev) => ({ ...prev, [reagent.id]: info }));
        }
      });

      return;
    }

    setLookups((prev) => ({
      ...prev,
      [reagent.id]: {
        status: result.status === 'error' ? 'error' : 'not-found',
        message: result.message,
      },
    }));
  }

  function handleFormulaChange(reagent: Reagent, formula: string) {
    if (readOnly) return;
    const computed = molarMassFromFormula(formula);
    const auto = autoMass[reagent.id];
    const canAutofill =
      computed !== null && (reagent.molarMass === null || (auto !== undefined && reagent.molarMass === auto));

    if (canAutofill) {
      setAutoMass((prev) => ({ ...prev, [reagent.id]: computed }));
      onChange(reagent.id, { formula, molarMass: computed });
      return;
    }

    setAutoMass((prev) => {
      if (!(reagent.id in prev)) return prev;
      const next = { ...prev };
      delete next[reagent.id];
      return next;
    });
    onChange(reagent.id, { formula });
  }

  function handleMolarMassChange(reagent: Reagent, value: number | null) {
    if (readOnly) return;
    setAutoMass((prev) => {
      if (!(reagent.id in prev)) return prev;
      const next = { ...prev };
      delete next[reagent.id];
      return next;
    });
    onChange(reagent.id, { molarMass: value });
  }

  function handleDragEnd(event: DragEndEvent) {
    if (readOnly) return;
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    onReorder(String(active.id), String(over.id));
  }

  function openPreview(reagent: Reagent) {
    if (reagent.pubchemCid === null) return;
    setPreview({ cid: reagent.pubchemCid, formula: reagent.formula });
  }

  return (
    <div className="flex min-w-0 flex-col gap-2.5">
      <TooltipProvider delayDuration={120}>
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
        <div className="min-w-0 overflow-hidden rounded-md border border-border">
          <div
            className="overflow-x-auto overscroll-x-contain focus-visible:ring-2 focus-visible:ring-primary/20 [contain:paint]"
            role="region"
            aria-label="Таблица реагентов"
            tabIndex={0}
          >
            <Table className="min-w-[940px] text-[13px] [&_td]:px-1.5 [&_td]:align-top [&_th]:px-1.5">
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead className="w-[112px]">Структура</TableHead>
                  <TableHead className="min-w-[96px]">Формула</TableHead>
                  <TableHead className="min-w-[150px]">CAS</TableHead>
                  <TableHead className="min-w-[122px]">Масса</TableHead>
                  <TableHead className="min-w-[92px]">M, г/моль</TableHead>
                  <TableHead className="w-[68px] text-right">n, моль</TableHead>
                  <TableHead className="w-[76px]">Эквив.</TableHead>
                  <TableHead className="w-[84px] text-center">Катализатор</TableHead>
                  <TableHead className="w-10">
                    <span className="sr-only">Действия</span>
                  </TableHead>
                </TableRow>
              </TableHeader>

              <TableBody>
                <SortableContext
                  items={reagents.map((reagent) => reagent.id)}
                  strategy={verticalListSortingStrategy}
                >
                  {reagents.map((reagent, index) => (
                    <SortableReagentRow
                      key={reagent.id}
                      reagent={reagent}
                      index={index}
                      isLimiting={reagent.id === limitingId}
                      errors={errors}
                      lookup={lookups[reagent.id]}
                      ghsInfo={ghs[reagent.id]}
                      readOnly={readOnly}
                      onChange={onChange}
                      onFormulaChange={handleFormulaChange}
                      onMolarMassChange={handleMolarMassChange}
                      onLookup={handleLookup}
                      onRemove={onRemove}
                      onPreview={openPreview}
                    />
                  ))}
                </SortableContext>
              </TableBody>
            </Table>
          </div>
        </div>
        </DndContext>
      </TooltipProvider>

      <div className="flex flex-wrap items-center gap-3">
        <Button
          type="button"
          variant="dashed"
          size="sm"
          onClick={onAdd}
          disabled={!canAdd || readOnly}
        >
          <Plus />
          Реагент
        </Button>
        <span className="text-xs text-muted-foreground">
          {readOnly
            ? 'Режим просмотра: таблица доступна только для чтения.'
            : canAdd
              ? 'Максимум 10 реагентов в записи'
              : 'Достигнут предел — 10 реагентов'}
        </span>
        <span className="text-[11px] text-muted-foreground">
          {readOnly
            ? 'Порядок строк и значения менять нельзя.'
            : 'Порядок строк меняется перетаскиванием за маркер слева.'}
        </span>
        <span className="text-[11px] text-muted-foreground md:hidden">
          Таблицу можно прокручивать вбок.
        </span>
      </div>

      <p className="text-[13px] text-subtle-foreground" aria-live="polite">
        {limiting ? (
          <>
            Лимитирующий реагент:{' '}
            <FormulaText value={limiting.formula} className="font-semibold text-foreground" /> · n ={' '}
            <span className="tabular-nums text-foreground">{formatAmount(molarAmount(limiting))}</span>{' '}
            моль
          </>
        ) : (
          'Лимитирующий реагент не определён — добавьте эквиваленты или массы реагентов.'
        )}
      </p>

      {errors.reagents && <p className="text-xs text-danger">{errors.reagents}</p>}

      <StructureDialog
        open={preview !== null}
        onOpenChange={(open) => {
          if (!open) setPreview(null);
        }}
        cid={preview?.cid ?? null}
        formula={preview?.formula ?? ''}
      />
    </div>
  );
}

interface RowProps {
  reagent: Reagent;
  index: number;
  isLimiting: boolean;
  errors: ValidationErrors;
  lookup?: LookupState;
  ghsInfo?: GhsInfo;
  readOnly: boolean;
  onChange: (id: string, patch: Partial<Reagent>) => void;
  onFormulaChange: (reagent: Reagent, formula: string) => void;
  onMolarMassChange: (reagent: Reagent, value: number | null) => void;
  onLookup: (reagent: Reagent) => void;
  onRemove: (id: string) => void;
  onPreview: (reagent: Reagent) => void;
}

function SortableReagentRow({
  reagent,
  index,
  isLimiting,
  errors,
  lookup,
  ghsInfo,
  readOnly,
  onChange,
  onFormulaChange,
  onMolarMassChange,
  onLookup,
  onRemove,
  onPreview,
}: RowProps) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: reagent.id,
    disabled: readOnly,
  });

  const style: CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.75 : undefined,
  };

  const amount = molarAmount(reagent);
  const unitValue: MassUnit = MASS_UNITS.some((unit) => unit.value === reagent.massUnit)
    ? reagent.massUnit
    : 'g';
  const ghsText = ghsInfo ? ghsSummary(ghsInfo) : null;

  const formulaError = errors[`reagent.${reagent.id}.formula`];
  const massError = errors[`reagent.${reagent.id}.mass`];
  const molarMassError = errors[`reagent.${reagent.id}.molarMass`];
  const equivalentsError = errors[`reagent.${reagent.id}.equivalents`];

  return (
    <tr
      ref={setNodeRef}
      style={style}
      className={cn(
        'border-b border-divider transition-colors hover:bg-muted/70',
        isLimiting && 'bg-primary-soft/40 hover:bg-primary-soft/50',
      )}
    >
      <TableCell className="w-[112px]">
        <div className="flex items-center gap-1">
          <button
            type="button"
            className="cursor-grab touch-none rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-primary/20 active:cursor-grabbing disabled:cursor-not-allowed disabled:opacity-50"
            aria-label={`Перетащить реагент ${index + 1}`}
            title={readOnly ? 'Режим просмотра: порядок менять нельзя' : 'Перетащить реагент'}
            disabled={readOnly}
            {...attributes}
            {...listeners}
          >
            <GripVertical className="size-4" />
          </button>

          {reagent.pubchemCid ? (
            <button
              type="button"
              className="cursor-zoom-in rounded-md focus-visible:ring-2 focus-visible:ring-primary/20"
              title="Открыть структуру крупнее"
              aria-label={`Открыть структуру ${reagent.formula || 'реагента'}`}
              onClick={() => onPreview(reagent)}
            >
              <img
                src={structureUrl(reagent.pubchemCid, 150)}
                alt={`Структура ${reagent.formula || 'реагента'}`}
                className="size-[64px] rounded-md border border-border bg-card object-contain p-1"
                loading="lazy"
              />
            </button>
          ) : (
            <div
              className="flex size-[64px] items-center justify-center rounded-md border border-dashed border-border-strong text-muted-foreground"
              title="Структура появится после поиска по CAS"
            >
              <FlaskConical className="size-5" aria-hidden="true" />
            </div>
          )}
        </div>

        <div className="mt-1 flex h-5 items-center gap-0.5">
          {ghsInfo && ghsInfo.pictograms.length > 0 && (
            <Tooltip>
              <TooltipTrigger asChild>
                <div
                  className="flex h-5 cursor-help items-center gap-0.5 rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-primary/20"
                  tabIndex={0}
                  aria-label={ghsText ?? 'Классификация GHS'}
                >
                  {ghsInfo.pictograms.map((pictogram) => (
                    <img
                      key={pictogram.url}
                      src={pictogramProxyUrl(pictogram.url)}
                      alt={pictogram.label}
                      className="size-4"
                      loading="lazy"
                    />
                  ))}
                </div>
              </TooltipTrigger>

              <TooltipContent>
                {ghsText && <p className="font-semibold text-warning">{ghsText}</p>}
                {ghsInfo.statements.length > 0 && (
                  <ul className="mt-1 space-y-0.5 text-muted-foreground">
                    {ghsInfo.statements.slice(0, 3).map((statement) => (
                      <li key={statement}>{statement}</li>
                    ))}
                  </ul>
                )}
                <p className="mt-1 text-[10px] text-muted-foreground">Источник: PubChem GHS</p>
              </TooltipContent>
            </Tooltip>
          )}
        </div>
      </TableCell>

      <TableCell>
        <Input
          type="text"
          className="h-8 px-2 text-[13px]"
          value={reagent.formula}
          placeholder="H2SO4"
          disabled={readOnly}
          aria-label={`Формула реагента ${index + 1}`}
          aria-invalid={Boolean(formulaError)}
          onChange={(event) => onFormulaChange(reagent, event.target.value)}
        />
        {reagent.formula.trim().length > 0 && (
          <p className="mt-1 text-[12px] leading-none">
            <FormulaText value={reagent.formula} className="font-medium text-subtle-foreground" />
          </p>
        )}
        {formulaError && <p className="mt-1 text-xs text-danger">{formulaError}</p>}
        {isLimiting && (
          <Badge variant="primary" className="mt-1">
            лимит
          </Badge>
        )}
      </TableCell>

      <TableCell className="w-[150px]">
        <div className="flex items-center gap-1">
          <Input
            type="text"
            className="h-8 w-full px-2 text-[13px] tabular-nums"
            value={reagent.cas}
            placeholder="50-78-2"
            disabled={readOnly}
            aria-label={`CAS реагента ${index + 1}`}
            onChange={(event) => onChange(reagent.id, { cas: event.target.value })}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault();
                onLookup(reagent);
              }
            }}
          />
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            title="Найти в PubChem"
            aria-label={`Найти реагент ${index + 1} в PubChem`}
            disabled={readOnly || lookup?.status === 'loading'}
            onClick={() => onLookup(reagent)}
          >
            <Search />
          </Button>
        </div>
        {lookup?.message && (
          <p
            className={cn(
              'mt-1 text-[10px] leading-snug',
              lookup.status === 'error' || lookup.status === 'not-found'
                ? 'text-danger'
                : 'text-muted-foreground',
            )}
          >
            {lookup.status === 'loading' ? 'Ищу…' : lookup.message}
          </p>
        )}
      </TableCell>

      <TableCell>
        <div className="flex items-center gap-1">
          <Input
            type="number"
            className="h-8 w-full px-2 text-[13px] tabular-nums"
            value={numberToString(reagent.mass)}
            min="0"
            step="any"
            inputMode="decimal"
            disabled={readOnly}
            aria-label={`Масса реагента ${index + 1}`}
            aria-invalid={Boolean(massError)}
            onChange={(event) => onChange(reagent.id, { mass: toNumberOrNull(event.target.value) })}
          />
          <Select
            value={unitValue}
            onValueChange={(value) => onChange(reagent.id, { massUnit: value as MassUnit })}
            disabled={readOnly}
          >
            <SelectTrigger
              className="h-8 w-[58px] px-1.5 text-[13px]"
              aria-label={`Единица массы реагента ${index + 1}`}
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {MASS_UNITS.map((unit) => (
                <SelectItem key={unit.value} value={unit.value}>
                  {unit.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        {massError && <p className="mt-1 text-xs text-danger">{massError}</p>}
      </TableCell>

      <TableCell>
        <Input
          type="number"
          className="h-8 px-2 text-[13px] tabular-nums"
          value={numberToString(reagent.molarMass)}
          min="0"
          step="any"
          inputMode="decimal"
          disabled={readOnly}
          aria-label={`Молярная масса реагента ${index + 1}`}
          aria-invalid={Boolean(molarMassError)}
          onChange={(event) => onMolarMassChange(reagent, toNumberOrNull(event.target.value))}
        />
        {molarMassError && <p className="mt-1 text-xs text-danger">{molarMassError}</p>}
      </TableCell>

      <TableCell
        className="text-right text-[13px] tabular-nums text-subtle-foreground"
        aria-label={`Количество вещества реагента ${index + 1}`}
      >
        {formatAmount(amount)}
      </TableCell>

      <TableCell>
        <Input
          type="number"
          className="h-8 px-2 text-[13px] tabular-nums"
          value={numberToString(reagent.equivalents)}
          min="0"
          step="0.01"
          inputMode="decimal"
          placeholder="1.00"
          disabled={readOnly}
          aria-label={`Эквиваленты реагента ${index + 1}`}
          aria-invalid={Boolean(equivalentsError)}
          onChange={(event) =>
            onChange(reagent.id, { equivalents: toNumberOrNull(event.target.value) })
          }
        />
        {equivalentsError && <p className="mt-1 text-xs text-danger">{equivalentsError}</p>}
      </TableCell>

      <TableCell className="text-center">
        <Checkbox
          checked={reagent.isCatalyst}
          disabled={readOnly}
          aria-label={`Катализатор ${index + 1}`}
          onCheckedChange={(checked) => onChange(reagent.id, { isCatalyst: checked === true })}
        />
        {reagent.isCatalyst && (
          <span className="mt-1 block text-[10px] font-bold tracking-wide text-muted-foreground uppercase">
            cat.
          </span>
        )}
      </TableCell>

      <TableCell>
        <Button
          type="button"
          variant="danger"
          size="icon-sm"
          title={readOnly ? 'Режим просмотра: удалять реагенты нельзя' : 'Удалить реагент'}
          aria-label={`Удалить реагент ${index + 1}`}
          disabled={readOnly}
          onClick={() => onRemove(reagent.id)}
        >
          <Trash2 />
        </Button>
      </TableCell>
    </tr>
  );
}
