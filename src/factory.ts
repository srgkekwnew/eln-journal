import type { Experiment, Product, Reagent } from './types';

/** Максимум строк в таблице реагентов (PRD, раздел 4). */
export const MAX_REAGENTS = 10;

/** Локальная дата в формате 'YYYY-MM-DD' (без сдвига часового пояса). */
export function todayIso(): string {
  const now = new Date();
  const local = new Date(now.getTime() - now.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 10);
}

export function newId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `id-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export function createReagent(): Reagent {
  return {
    id: newId(),
    formula: '',
    cas: '',
    pubchemCid: null,
    mass: null,
    massUnit: 'g',
    molarMass: null,
    density: null,
    volume: null,
    volumeUnit: 'ml',
    concentration: null,
    concentrationUnit: 'mol/l',
    equivalents: null,
    isBase: false,
    isCatalyst: false,
  };
}

export function createProduct(): Product {
  return {
    formula: '',
    cas: '',
    pubchemCid: null,
    molarMass: null,
    actualYield: null,
    actualYieldUnit: 'g',
    productAttachments: [],
  };
}

export function createExperiment(ownerId = ''): Experiment {
  const now = new Date().toISOString();
  return {
    id: newId(),
    ownerId,
    isShared: false,
    sharedRole: null,
    title: '',
    date: todayIso(),
    status: 'draft',
    temperatureC: null,
    durationNote: '',
    solvent: '',
    atmosphere: '',
    observations: '',
    conclusion: '',
    reagents: [createReagent()],
    product: null,
    attachments: [],
    createdAt: now,
    updatedAt: now,
  };
}
