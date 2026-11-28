import { useState } from 'react';
import { FlaskConical, Paperclip, Search } from 'lucide-react';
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
import { formatGrams, formatPercent } from '../calculations';
import { numberToString, toNumberOrNull } from '../inputs';
import { molarMassFromFormula } from '../molarMass';
import { isValidCas, lookupCompoundByCas, structureUrl } from '../pubchem';
import { cn } from '@/lib/utils';
import type { AttachmentMeta, MassUnit, Product, Reagent } from '../types';
import type { ValidationErrors } from '../validation';
import Attachments from './Attachments';
import FormulaText from './FormulaText';
import StructureDialog from './StructureDialog';

interface Props {
  product: Product;
  limiting: Reagent | null;
  theoreticalG: number | null;
  percent: number | null;
  errors: ValidationErrors;
  attachmentsDisabled: boolean;
  /** Viewer: поля и поиск только для чтения. */
  readOnly?: boolean;
  onChange: (patch: Partial<Product>) => void;
  onAddProductAttachment: (meta: AttachmentMeta, blob: Blob) => Promise<void>;
  onRemoveProductAttachment: (id: string) => Promise<void>;
}

interface LookupState {
  status: 'loading' | 'ok' | 'not-found' | 'error';
  message?: string;
}

const MASS_UNITS: Array<{ value: MassUnit; label: string }> = [
  { value: 'g', label: 'г' },
  { value: 'mg', label: 'мг' },
];

const LOOKUP_TIMEOUT_MS = 8000;

export default function ProductFields({
  product,
  limiting,
  theoreticalG,
  percent,
  errors,
  attachmentsDisabled,
  readOnly = false,
  onChange,
  onAddProductAttachment,
  onRemoveProductAttachment,
}: Props) {
  const [lookup, setLookup] = useState<LookupState | null>(null);
  const [autoMass, setAutoMass] = useState<number | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);

  function handleFormulaChange(formula: string) {
    if (readOnly) return;
    const computed = molarMassFromFormula(formula);
    const canAutofill =
      computed !== null && (product.molarMass === null || product.molarMass === autoMass);

    if (canAutofill) {
      setAutoMass(computed);
      onChange({ formula, molarMass: computed });
      return;
    }

    setAutoMass(null);
    onChange({ formula });
  }

  async function handleLookup() {
    if (readOnly) return;
    if (!isValidCas(product.cas)) {
      setLookup({ status: 'error', message: 'Проверьте формат CAS: например, 50-78-2' });
      return;
    }

    setLookup({ status: 'loading' });

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), LOOKUP_TIMEOUT_MS);
    const result = await lookupCompoundByCas(product.cas, controller.signal);
    clearTimeout(timer);

    if (result.status === 'ok') {
      onChange({
        formula: result.compound.formula,
        molarMass: result.compound.molarMass,
        pubchemCid: result.compound.cid,
      });
      setLookup({ status: 'ok', message: `PubChem: CID ${result.compound.cid}` });
      return;
    }

    setLookup({
      status: result.status === 'error' ? 'error' : 'not-found',
      message: result.message,
    });
  }

  const unitValue: MassUnit = MASS_UNITS.some((unit) => unit.value === product.actualYieldUnit)
    ? product.actualYieldUnit
    : 'g';

  const yieldError =
    percent !== null && percent > 100
      ? 'Выход не может превышать 100% (проверьте массы)'
      : null;

  return (
    <div className="flex flex-col gap-4">
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(220px,320px)]">
      <div className="grid content-start gap-3 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="product-formula">Формула продукта</Label>
          <Input
            id="product-formula"
            type="text"
            value={product.formula}
            placeholder="C9H8O4"
            disabled={readOnly}
            onChange={(event) => handleFormulaChange(event.target.value)}
          />
          {product.formula.trim().length > 0 && (
            <p className="text-[12px] leading-none">
              <FormulaText value={product.formula} className="font-medium text-subtle-foreground" />
            </p>
          )}
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="product-cas">CAS продукта</Label>
          <div className="flex items-center gap-1">
            <Input
              id="product-cas"
              type="text"
              className="tabular-nums"
              value={product.cas}
              placeholder="50-78-2"
              disabled={readOnly}
              onChange={(event) => onChange({ cas: event.target.value })}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault();
                  void handleLookup();
                }
              }}
            />
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              title="Найти в PubChem"
              aria-label="Найти продукт в PubChem"
              disabled={readOnly || lookup?.status === 'loading'}
              onClick={() => void handleLookup()}
            >
              <Search />
            </Button>
          </div>
          {lookup?.message && (
            <p
              className={cn(
                'text-[11px] leading-snug',
                lookup.status === 'error' || lookup.status === 'not-found'
                  ? 'text-danger'
                  : 'text-muted-foreground',
              )}
            >
              {lookup.status === 'loading' ? 'Ищу в PubChem…' : lookup.message}
            </p>
          )}
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="product-molar-mass">Молярная масса, г/моль</Label>
          <Input
            id="product-molar-mass"
            type="number"
            className="tabular-nums"
            min="0"
            step="any"
            inputMode="decimal"
            value={numberToString(product.molarMass)}
            placeholder="180.16"
            disabled={readOnly}
            aria-invalid={Boolean(errors['product.molarMass'])}
            onChange={(event) => {
              setAutoMass(null);
              onChange({ molarMass: toNumberOrNull(event.target.value) });
            }}
          />
          {errors['product.molarMass'] && (
            <p className="text-xs text-danger">{errors['product.molarMass']}</p>
          )}
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="product-actual-yield">Практический выход</Label>
          <div className="flex items-center gap-1.5">
            <Input
              id="product-actual-yield"
              type="number"
              className="tabular-nums"
              min="0"
              step="any"
              inputMode="decimal"
              value={numberToString(product.actualYield)}
              placeholder="7.50"
              disabled={readOnly}
              aria-invalid={Boolean(errors['product.actualYield'])}
              onChange={(event) => onChange({ actualYield: toNumberOrNull(event.target.value) })}
            />
            <Select
              value={unitValue}
              onValueChange={(value) => onChange({ actualYieldUnit: value as MassUnit })}
              disabled={readOnly}
            >
              <SelectTrigger
                className="w-[76px] px-2"
                aria-label="Единица практического выхода"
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
          {errors['product.actualYield'] && (
            <p className="text-xs text-danger">{errors['product.actualYield']}</p>
          )}
        </div>
      </div>

      <div className="flex flex-col gap-2">
        <div className="flex min-h-[150px] flex-col items-center justify-center gap-1 rounded-md border border-border bg-card p-2">
          {product.pubchemCid ? (
            <>
              <button
                type="button"
                className="cursor-zoom-in rounded-md focus-visible:ring-2 focus-visible:ring-primary/20"
                title="Открыть структуру крупнее"
                aria-label={`Открыть структуру ${product.formula || 'продукта'}`}
                onClick={() => setPreviewOpen(true)}
              >
                <img
                  src={structureUrl(product.pubchemCid, 300)}
                  alt={`Структура ${product.formula || 'продукта'}`}
                  className="max-h-[150px] w-auto object-contain"
                  loading="lazy"
                />
              </button>
              <span className="text-[10px] text-muted-foreground">Нажмите, чтобы увеличить</span>
            </>
          ) : (
            <div className="flex flex-col items-center gap-2 text-center">
              <FlaskConical className="size-6 text-muted-foreground" aria-hidden="true" />
              <span className="text-[11px] leading-snug text-muted-foreground">
                Структура появится после поиска по CAS
              </span>
            </div>
          )}
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div className="rounded-md bg-muted px-2.5 py-2.5 sm:px-3">
            <span className="label-caps">Теоретический, г</span>
            <span className="mt-0.5 block text-[15px] font-semibold tabular-nums">
              {formatGrams(theoreticalG)}
            </span>
          </div>
          <div
            className={cn(
              'rounded-md px-2.5 py-2.5 sm:px-3',
              yieldError ? 'bg-danger-soft' : 'bg-primary-soft',
            )}
          >
            <span className="label-caps">Выход, %</span>
            <span
              className={cn(
                'mt-0.5 block text-[15px] font-semibold tabular-nums',
                yieldError ? 'text-danger' : 'text-primary',
              )}
            >
              {formatPercent(percent)}
            </span>
          </div>
        </div>

        {yieldError && (
          <p className="text-xs text-danger" role="alert">
            {yieldError}
          </p>
        )}

        <p className="text-[11px] leading-snug text-muted-foreground">
          {!limiting
            ? 'Определите лимитирующий реагент, чтобы посчитать выход.'
            : product.molarMass === null
              ? 'Укажите молярную массу продукта.'
              : 'Выход считается по лимитирующему реагенту.'}
        </p>
      </div>
      </div>

      <div className="border-t border-divider pt-3">
        <div className="mb-2 flex flex-wrap items-center gap-2">
          <Paperclip className="size-3.5 text-primary" aria-hidden="true" />
          <span className="label-caps">Анализ продукта</span>
          <span className="text-[11px] text-muted-foreground">
            ЯМР, ИК, масс-спектры · до 25 МБ
          </span>
        </div>
        <Attachments
          attachments={product.productAttachments}
          disabled={attachmentsDisabled}
          readOnly={readOnly}
          onAdd={onAddProductAttachment}
          onRemove={onRemoveProductAttachment}
        />
      </div>

      <StructureDialog
        open={previewOpen}
        onOpenChange={setPreviewOpen}
        cid={product.pubchemCid}
        formula={product.formula}
      />
    </div>
  );
}
