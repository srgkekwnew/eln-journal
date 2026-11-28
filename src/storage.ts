import type {
  AttachmentMeta,
  ConcUnit,
  Experiment,
  MassUnit,
  Product,
  Reagent,
  Status,
  VolumeUnit,
} from './types';

/** Ключ localStorage (PRD, раздел 6). */
export const STORAGE_KEY = 'eln.v1.experiments';

export interface StoredState {
  version: 1;
  experiments: Experiment[];
}

export interface LoadResult {
  experiments: Experiment[];
  error: string | null;
}

type ReadableStorage = Pick<Storage, 'getItem'>;
type WritableStorage = Pick<Storage, 'setItem'>;

const READ_ERROR = 'Не удалось прочитать данные журнала — файл повреждён';
const WRITE_ERROR = 'Не удалось сохранить данные журнала';
const QUOTA_ERROR = 'Не хватает места в хранилище браузера — освободите место и повторите';

const STATUSES: readonly Status[] = ['draft', 'in_progress', 'done'];
const MASS_UNITS: readonly MassUnit[] = ['g', 'mg', 'kg'];
const VOLUME_UNITS: readonly VolumeUnit[] = ['ml', 'l'];
const CONC_UNITS: readonly ConcUnit[] = ['mol/l', 'mmol/l'];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function pick<T extends string>(value: unknown, allowed: readonly T[], fallback: T): T {
  return typeof value === 'string' && (allowed as readonly string[]).includes(value)
    ? (value as T)
    : fallback;
}

function numberOrNull(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function stringOrEmpty(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function normalizeReagent(value: unknown): Reagent {
  const source = (isRecord(value) ? value : {}) as Record<string, unknown>;

  return {
    id:
      typeof source.id === 'string' && source.id.length > 0
        ? source.id
        : `reagent-${Math.random().toString(36).slice(2, 10)}`,
    formula: stringOrEmpty(source.formula),
    cas: stringOrEmpty(source.cas),
    pubchemCid: numberOrNull(source.pubchemCid),
    mass: numberOrNull(source.mass),
    massUnit: pick(source.massUnit, MASS_UNITS, 'g'),
    molarMass: numberOrNull(source.molarMass),
    density: numberOrNull(source.density),
    volume: numberOrNull(source.volume),
    volumeUnit: pick(source.volumeUnit, VOLUME_UNITS, 'ml'),
    concentration: numberOrNull(source.concentration),
    concentrationUnit: pick(source.concentrationUnit, CONC_UNITS, 'mol/l'),
    equivalents: numberOrNull(source.equivalents),
    isBase: source.isBase === true,
    isCatalyst: source.isCatalyst === true,
  };
}

function normalizeAttachment(value: unknown): AttachmentMeta {
  const source = (isRecord(value) ? value : {}) as Record<string, unknown>;

  return {
    id:
      typeof source.id === 'string' && source.id.length > 0
        ? source.id
        : `file-${Math.random().toString(36).slice(2, 10)}`,
    name: stringOrEmpty(source.name) || 'файл',
    mime: stringOrEmpty(source.mime) || 'application/octet-stream',
    size:
      typeof source.size === 'number' && Number.isFinite(source.size) && source.size >= 0
        ? source.size
        : 0,
    addedAt: stringOrEmpty(source.addedAt) || new Date().toISOString(),
  };
}

function normalizeProduct(value: unknown): Product | null {
  if (!isRecord(value)) return null;

  return {
    formula: stringOrEmpty(value.formula),
    cas: stringOrEmpty(value.cas),
    pubchemCid: numberOrNull(value.pubchemCid),
    molarMass: numberOrNull(value.molarMass),
    actualYield: numberOrNull(value.actualYield),
    actualYieldUnit: pick(value.actualYieldUnit, MASS_UNITS, 'g'),
    productAttachments: Array.isArray(value.productAttachments)
      ? value.productAttachments.map(normalizeAttachment)
      : [],
  };
}

/**
 * Приводит запись из хранилища к валидному виду: защищает Select и расчёты
 * от данных, сохранённых старой версией приложения или повреждённых вручную.
 */
export function normalizeExperiment(experiment: Experiment): Experiment {
  const source = experiment as unknown as Record<string, unknown>;
  const now = new Date().toISOString();

  return {
    ...experiment,
    id: stringOrEmpty(source.id) || `experiment-${Math.random().toString(36).slice(2, 10)}`,
    title: stringOrEmpty(source.title),
    date: stringOrEmpty(source.date),
    status: pick(source.status, STATUSES, 'draft'),
    temperatureC: numberOrNull(source.temperatureC),
    durationNote: stringOrEmpty(source.durationNote),
    solvent: stringOrEmpty(source.solvent),
    atmosphere: stringOrEmpty(source.atmosphere),
    observations: stringOrEmpty(source.observations),
    conclusion: stringOrEmpty(source.conclusion),
    reagents: Array.isArray(source.reagents) ? source.reagents.map(normalizeReagent) : [],
    product: normalizeProduct(source.product),
    attachments: Array.isArray(source.attachments)
      ? source.attachments.map(normalizeAttachment)
      : [],
    createdAt: stringOrEmpty(source.createdAt) || now,
    updatedAt: stringOrEmpty(source.updatedAt) || now,
  };
}

/** Минимальная проверка структуры записи, чтобы не падать на испорченных данных. */
export function isExperiment(value: unknown): value is Experiment {
  if (!isRecord(value)) return false;
  if (typeof value.id !== 'string' || value.id.length === 0) return false;
  if (typeof value.title !== 'string') return false;
  if (typeof value.date !== 'string') return false;
  return true;
}

function extractExperiments(parsed: unknown): Experiment[] | null {
  const list = Array.isArray(parsed)
    ? parsed
    : isRecord(parsed) && Array.isArray(parsed.experiments)
      ? parsed.experiments
      : null;

  if (!list) return null;

  return list.filter(isExperiment).map(normalizeExperiment);
}

export function loadExperiments(storage: ReadableStorage): LoadResult {
  let raw: string | null;
  try {
    raw = storage.getItem(STORAGE_KEY);
  } catch {
    return { experiments: [], error: READ_ERROR };
  }

  if (raw === null || raw.trim() === '') {
    return { experiments: [], error: null };
  }

  try {
    const parsed: unknown = JSON.parse(raw);
    const experiments = extractExperiments(parsed);
    if (experiments === null) {
      return { experiments: [], error: READ_ERROR };
    }
    return { experiments, error: null };
  } catch {
    return { experiments: [], error: READ_ERROR };
  }
}

export function saveExperiments(storage: WritableStorage, experiments: Experiment[]): string | null {
  const payload: StoredState = { version: 1, experiments };
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(payload));
    return null;
  } catch (error) {
    const name = isRecord(error) ? String(error.name) : '';
    if (name === 'QuotaExceededError' || name === 'NS_ERROR_DOM_QUOTA_REACHED') {
      return QUOTA_ERROR;
    }
    return WRITE_ERROR;
  }
}
