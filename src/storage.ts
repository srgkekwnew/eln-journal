import { newId } from './factory';
import { deleteExperimentFiles } from './files';
import { getSupabase } from './supabase';
import type {
  AttachmentMeta,
  ConcUnit,
  Experiment,
  MassUnit,
  Product,
  Reagent,
  ShareRole,
  Status,
  VolumeUnit,
} from './types';

/** Результат чтения журнала. */
export interface LoadResult {
  experiments: Experiment[];
  error: string | null;
}

/** Результат создания/обновления записи. */
export interface SaveResult {
  experiment: Experiment | null;
  error: string | null;
}

export interface DeleteResult {
  error: string | null;
}

/** Результат приглашения соавтора. */
export interface ShareResult {
  error: string | null;
  success: string | null;
}

const STATUSES: readonly Status[] = ['draft', 'in_progress', 'done'];
const MASS_UNITS: readonly MassUnit[] = ['g', 'mg', 'kg'];
const VOLUME_UNITS: readonly VolumeUnit[] = ['ml', 'l'];
const CONC_UNITS: readonly ConcUnit[] = ['mol/l', 'mmol/l'];
const SHARE_ROLES: readonly ShareRole[] = ['viewer', 'editor'];

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Поля, которые читаем из PostgREST. Явный список не тянет лишние колонки. */
const EXPERIMENT_SELECT = `
  id, user_id, title, experiment_date, status, temperature_c, duration_note, solvent,
  atmosphere, observations, conclusion, created_at, updated_at,
  reagents (
    id, position, formula, cas, pubchem_cid, mass, mass_unit, molar_mass,
    density, volume, volume_unit, concentration, concentration_unit,
    equivalents, is_base, is_catalyst
  ),
  products (
    id, formula, cas, pubchem_cid, molar_mass, actual_yield, actual_yield_unit
  ),
  attachments (
    id, product_id, scope, name, mime, size_bytes, storage_path, added_at
  ),
  experiment_collaborators (
    user_id, role
  )
`;

export interface ReagentRow {
  id: string;
  position: number;
  formula: string | null;
  cas: string | null;
  pubchem_cid: number | string | null;
  mass: number | string | null;
  mass_unit: string | null;
  molar_mass: number | string | null;
  density: number | string | null;
  volume: number | string | null;
  volume_unit: string | null;
  concentration: number | string | null;
  concentration_unit: string | null;
  equivalents: number | string | null;
  is_base: boolean | null;
  is_catalyst: boolean | null;
}

export interface ProductRow {
  id: string;
  formula: string | null;
  cas: string | null;
  pubchem_cid: number | string | null;
  molar_mass: number | string | null;
  actual_yield: number | string | null;
  actual_yield_unit: string | null;
}

export interface AttachmentRow {
  id: string;
  product_id: string | null;
  scope: string | null;
  name: string | null;
  mime: string | null;
  size_bytes: number | string | null;
  storage_path: string | null;
  added_at: string | null;
}

/** Строка приглашения: RLS отдаёт соавтору только его собственное приглашение. */
export interface CollaboratorRow {
  user_id: string;
  role: string | null;
}

export interface ExperimentRow {
  id: string;
  user_id: string;
  title: string | null;
  experiment_date: string | null;
  status: string | null;
  temperature_c: number | string | null;
  duration_note: string | null;
  solvent: string | null;
  atmosphere: string | null;
  observations: string | null;
  conclusion: string | null;
  created_at: string | null;
  updated_at: string | null;
  reagents: ReagentRow[] | null;
  /** PostgREST может вернуть объект для связи 1:1 или массив — поддерживаем оба. */
  products: ProductRow | ProductRow[] | null;
  attachments: AttachmentRow[] | null;
  /**
   * Приглашения по этой записи. Владелец видит все строки, соавтор — только
   * свою. Роль текущего пользователя вычисляется в mapExperimentRow.
   */
  experiment_collaborators?: CollaboratorRow[] | null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function pick<T extends string>(value: unknown, allowed: readonly T[], fallback: T): T {
  return typeof value === 'string' && (allowed as readonly string[]).includes(value)
    ? (value as T)
    : fallback;
}

function numberOrNull(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function integerOrZero(value: unknown): number {
  const number = numberOrNull(value);
  return number === null ? 0 : Math.max(0, Math.round(number));
}

function stringOrEmpty(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function isUuid(value: string): boolean {
  return UUID_RE.test(value);
}

function ensureUuid(value: string): string {
  return isUuid(value) ? value : newId();
}

export function normalizeReagent(value: unknown): Reagent {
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

export function normalizeAttachment(value: unknown): AttachmentMeta {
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
    storagePath:
      typeof source.storagePath === 'string' && source.storagePath.length > 0
        ? source.storagePath
        : undefined,
  };
}

export function normalizeProduct(value: unknown): Product | null {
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
 * Приводит запись к валидному виду: защищает Select и расчёты от неполных
 * или повреждённых данных, в том числе от старых версий формата.
 */
export function normalizeExperiment(experiment: Experiment): Experiment {
  const source = experiment as unknown as Record<string, unknown>;
  const now = new Date().toISOString();
  const isShared = source.isShared === true;

  return {
    ...experiment,
    id: stringOrEmpty(source.id) || `experiment-${Math.random().toString(36).slice(2, 10)}`,
    ownerId: stringOrEmpty(source.ownerId),
    isShared,
    // У совместной записи без известной роли сохраняем прежнее поведение —
    // editor; у собственной записи роли нет.
    sharedRole: isShared ? pick(source.sharedRole, SHARE_ROLES, 'editor') : null,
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

/** Минимальная проверка структуры записи (используется в тестах и защитных местах). */
export function isExperiment(value: unknown): value is Experiment {
  if (!isRecord(value)) return false;
  if (typeof value.id !== 'string' || value.id.length === 0) return false;
  if (typeof value.title !== 'string') return false;
  if (typeof value.date !== 'string') return false;
  return true;
}

/** Строка БД → реагент приложения. */
export function mapReagentRow(row: ReagentRow): Reagent {
  return normalizeReagent({
    id: row.id,
    formula: row.formula,
    cas: row.cas,
    pubchemCid: numberOrNull(row.pubchem_cid),
    mass: numberOrNull(row.mass),
    massUnit: row.mass_unit,
    molarMass: numberOrNull(row.molar_mass),
    density: numberOrNull(row.density),
    volume: numberOrNull(row.volume),
    volumeUnit: row.volume_unit,
    concentration: numberOrNull(row.concentration),
    concentrationUnit: row.concentration_unit,
    equivalents: numberOrNull(row.equivalents),
    isBase: row.is_base === true,
    isCatalyst: row.is_catalyst === true,
  });
}

/** Строка БД → метаданные вложения. */
export function mapAttachmentRow(row: AttachmentRow): AttachmentMeta {
  return normalizeAttachment({
    id: row.id,
    name: row.name,
    mime: row.mime,
    size: integerOrZero(row.size_bytes),
    addedAt: row.added_at,
    storagePath: row.storage_path,
  });
}

/** Строка БД → продукт с его вложениями. */
export function mapProductRow(row: ProductRow, productAttachments: AttachmentMeta[]): Product {
  return {
    formula: stringOrEmpty(row.formula),
    cas: stringOrEmpty(row.cas),
    pubchemCid: numberOrNull(row.pubchem_cid),
    molarMass: numberOrNull(row.molar_mass),
    actualYield: numberOrNull(row.actual_yield),
    actualYieldUnit: pick(row.actual_yield_unit, MASS_UNITS, 'g'),
    productAttachments,
  };
}

/**
 * Строка вложенного select → эксперимент приложения.
 * `currentUserId` нужен, чтобы отличить свою запись от совместной.
 */
export function mapExperimentRow(
  row: ExperimentRow,
  currentUserId: string | null = null,
): Experiment {
  const ownerId = stringOrEmpty(row.user_id);
  const rawAttachments = Array.isArray(row.attachments) ? row.attachments : [];
  const productRow = Array.isArray(row.products)
    ? (row.products[0] ?? null)
    : (row.products ?? null);

  const productAttachments = productRow
    ? rawAttachments
        .filter((attachment) => attachment.scope === 'product' && attachment.product_id === productRow.id)
        .sort(byAddedAt)
        .map(mapAttachmentRow)
    : [];

  const attachments = rawAttachments
    .filter((attachment) => attachment.scope !== 'product' && !attachment.product_id)
    .sort(byAddedAt)
    .map(mapAttachmentRow);

  const reagents = (Array.isArray(row.reagents) ? row.reagents : [])
    .slice()
    .sort((left, right) => left.position - right.position)
    .map(mapReagentRow);

  const collaboratorRows = Array.isArray(row.experiment_collaborators)
    ? row.experiment_collaborators
    : [];
  const isShared = Boolean(currentUserId && ownerId && ownerId !== currentUserId);
  const ownInvitation = currentUserId
    ? collaboratorRows.find((collaborator) => collaborator.user_id === currentUserId)
    : undefined;
  // Неизвестная/отсутствующая роль у совместной записи — editor: это значение
  // по умолчанию колонки и поведение до появления ролей.
  const sharedRole = isShared
    ? pick(ownInvitation?.role, SHARE_ROLES, 'editor')
    : null;

  return normalizeExperiment({
    id: row.id,
    ownerId,
    isShared,
    sharedRole,
    title: stringOrEmpty(row.title),
    date: stringOrEmpty(row.experiment_date),
    status: pick(row.status, STATUSES, 'draft'),
    temperatureC: numberOrNull(row.temperature_c),
    durationNote: stringOrEmpty(row.duration_note),
    solvent: stringOrEmpty(row.solvent),
    atmosphere: stringOrEmpty(row.atmosphere),
    observations: stringOrEmpty(row.observations),
    conclusion: stringOrEmpty(row.conclusion),
    reagents,
    product: productRow ? mapProductRow(productRow, productAttachments) : null,
    attachments,
    createdAt: stringOrEmpty(row.created_at),
    updatedAt: stringOrEmpty(row.updated_at),
  });
}

function byAddedAt(left: AttachmentRow, right: AttachmentRow): number {
  return stringOrEmpty(left.added_at).localeCompare(stringOrEmpty(right.added_at));
}

/**
 * Реагент → строка для insert/upsert. Порядок задаётся position.
 * `user_id` — всегда владелец эксперимента: этого требует составной FK.
 */
export function toReagentRow(
  experimentId: string,
  ownerId: string,
  reagent: Reagent,
  position: number,
): Record<string, unknown> {
  return {
    id: ensureUuid(reagent.id),
    user_id: ownerId,
    experiment_id: experimentId,
    position,
    formula: reagent.formula,
    cas: reagent.cas,
    pubchem_cid: reagent.pubchemCid,
    mass: reagent.mass,
    mass_unit: reagent.massUnit,
    molar_mass: reagent.molarMass,
    density: reagent.density,
    volume: reagent.volume,
    volume_unit: reagent.volumeUnit,
    concentration: reagent.concentration,
    concentration_unit: reagent.concentrationUnit,
    equivalents: reagent.equivalents,
    is_base: reagent.isBase,
    is_catalyst: reagent.isCatalyst,
  };
}

/** Продукт → строка для insert/upsert. `user_id` — владелец эксперимента. */
export function toProductRow(
  experimentId: string,
  ownerId: string,
  product: Product,
): Record<string, unknown> {
  return {
    user_id: ownerId,
    experiment_id: experimentId,
    formula: product.formula,
    cas: product.cas,
    pubchem_cid: product.pubchemCid,
    molar_mass: product.molarMass,
    actual_yield: product.actualYield,
    actual_yield_unit: product.actualYieldUnit,
  };
}

/** Метаданные вложения → строка таблицы attachments. */
export function toAttachmentRow(input: {
  experimentId: string;
  ownerId: string;
  productId: string | null;
  scope: 'experiment' | 'product';
  attachment: AttachmentMeta;
}): Record<string, unknown> {
  const { experimentId, ownerId, productId, scope, attachment } = input;
  if (!attachment.storagePath) {
    throw new Error('Не найден путь файла в Supabase Storage');
  }

  return {
    id: ensureUuid(attachment.id),
    user_id: ownerId,
    experiment_id: experimentId,
    product_id: productId,
    scope,
    name: attachment.name || 'файл',
    mime: attachment.mime || 'application/octet-stream',
    size_bytes: integerOrZero(attachment.size),
    storage_path: attachment.storagePath,
    added_at: attachment.addedAt,
  };
}

/** Понятное сообщение для ошибок PostgREST / сети. */
export function mapDataError(
  error: unknown,
  fallback = 'Не удалось выполнить запрос к Supabase. Попробуйте ещё раз.',
): string {
  const source = isRecord(error) ? error : {};
  const message = String(source.message ?? '').toLowerCase();
  const code = String(source.code ?? '');

  if (
    message.includes('failed to fetch') ||
    message.includes('fetch failed') ||
    message.includes('network') ||
    message.includes('timed out')
  ) {
    return 'Нет связи с сервером Supabase. Проверьте интернет и повторите';
  }

  if (
    message.includes('jwt') ||
    message.includes('token') ||
    message.includes('session') ||
    code === 'PGRST301'
  ) {
    return 'Сессия истекла. Войдите заново';
  }

  if (message.includes('permission denied') || message.includes('row-level security') || code === '42501') {
    return 'Нет доступа к данным. Войдите заново';
  }

  if (code === '23502' || code === '23514' || code === '22P02') {
    return 'Данные не прошли проверку. Проверьте заполнение полей';
  }

  if (code === '23503') {
    return 'Связанная запись не найдена. Обновите страницу и повторите';
  }

  if (code === '23505') {
    return 'Такая запись уже существует';
  }

  if (code === 'PGRST116') {
    return 'Запись не найдена. Обновите страницу';
  }

  // Старая схема без experiment_collaborators.role: подсказываем миграцию.
  if (
    code === '42703' ||
    code === 'PGRST204' ||
    (message.includes('experiment_collaborators') && message.includes('role'))
  ) {
    return 'Схема базы устарела. Примените supabase/05_roles.sql';
  }

  if (
    code === 'PGRST202' ||
    message.includes('could not find the function') ||
    message.includes('function public.share_experiment')
  ) {
    return 'Серверная функция не найдена. Примените supabase/04_collaboration.sql, затем supabase/05_roles.sql';
  }

  return fallback;
}

/**
 * Переводит код, который вернула RPC share_experiment, в сообщение интерфейса.
 * Отдельная чистая функция — её удобно тестировать без Supabase.
 */
export function mapShareStatus(
  status: unknown,
  email: string,
  role: ShareRole = 'editor',
): ShareResult {
  const address = email.trim().toLowerCase() || 'этот email';
  const canEdit = role === 'editor';

  switch (status) {
    case 'ok':
      return {
        error: null,
        success: canEdit
          ? `Доступ открыт: ${address} может просматривать и редактировать запись.`
          : `Доступ открыт: ${address} может только просматривать запись.`,
      };
    case 'updated':
      return {
        error: null,
        success: canEdit
          ? `Права обновлены: ${address} теперь может просматривать и редактировать запись.`
          : `Права обновлены: ${address} теперь может только просматривать запись.`,
      };
    case 'already_shared':
      return {
        error: null,
        success: canEdit
          ? `У пользователя ${address} уже есть доступ к этой записи с правом редактирования.`
          : `У пользователя ${address} уже есть доступ к этой записи только для просмотра.`,
      };
    case 'invalid_role':
      return {
        error: 'Выберите уровень доступа: «Редактирование» или «Только просмотр».',
        success: null,
      };
    case 'user_not_found':
      return {
        error: `Пользователь с email ${address} не найден. Он должен сначала зарегистрироваться в LabProb.`,
        success: null,
      };
    case 'self':
      return { error: 'Это ваш собственный эксперимент.', success: null };
    case 'not_owner':
      return { error: 'Поделиться записью может только её владелец.', success: null };
    case 'not_found':
      return { error: 'Эксперимент не найден. Обновите страницу.', success: null };
    case 'invalid_email':
      return { error: 'Проверьте email: например, anna@example.test', success: null };
    case 'not_authenticated':
      return { error: 'Сессия истекла. Войдите заново.', success: null };
    default:
      return { error: 'Не удалось поделиться записью. Попробуйте ещё раз.', success: null };
  }
}

/** Приглашает зарегистрированного пользователя по email через RPC. */
export async function shareExperiment(
  experimentId: string,
  colleagueEmail: string,
  role: ShareRole = 'editor',
): Promise<ShareResult> {
  const email = colleagueEmail.trim().toLowerCase();

  try {
    const { data, error } = await getSupabase().rpc('share_experiment', {
      p_experiment_id: experimentId,
      p_email: email,
      p_role: role,
    });

    if (error) {
      return {
        error: mapDataError(error, 'Не удалось поделиться записью. Попробуйте ещё раз.'),
        success: null,
      };
    }

    return mapShareStatus(data, email, role);
  } catch (error) {
    return {
      error: mapDataError(error, 'Не удалось поделиться записью. Попробуйте ещё раз.'),
      success: null,
    };
  }
}

/**
 * Загружает свои и совместные записи.
 *
 * Явного фильтра `.eq('user_id')` здесь нет намеренно: RLS через
 * `can_access_experiment` возвращает и собственные эксперименты, и те, где
 * текущий пользователь есть в `experiment_collaborators`. Это JOIN на стороне
 * базы; клиентский фильтр по user_id скрыл бы совместные записи.
 * `currentUserId` нужен только для вычисления `isShared`.
 */
export async function loadExperiments(currentUserId: string): Promise<LoadResult> {
  try {
    const { data, error } = await getSupabase()
      .from('experiments')
      .select(EXPERIMENT_SELECT)
      .order('updated_at', { ascending: false });

    if (error) return { experiments: [], error: mapDataError(error) };

    const rows = (data ?? []) as unknown as ExperimentRow[];
    return {
      experiments: rows.map((row) => mapExperimentRow(row, currentUserId)),
      error: null,
    };
  } catch (error) {
    return { experiments: [], error: mapDataError(error) };
  }
}

/**
 * Создаёт эксперимент, затем его реагенты, продукт и (для копии) вложения.
 * При ошибке дочерней вставки удаляет родителя, чтобы не оставить половину записи.
 */
export async function createExperiment(
  userId: string,
  experiment: Experiment,
): Promise<SaveResult> {
  const supabase = getSupabase();
  const experimentId = ensureUuid(experiment.id);
  // Новый эксперимент всегда принадлежит текущему пользователю. Если это
  // копия совместной записи, App уже передал ownerId = session.userId.
  const ownerId = experiment.ownerId || userId;

  const { data: parent, error } = await supabase
    .from('experiments')
    .insert({
      id: experimentId,
      user_id: ownerId,
      title: experiment.title.trim(),
      experiment_date: experiment.date,
      status: experiment.status,
      temperature_c: experiment.temperatureC,
      duration_note: experiment.durationNote,
      solvent: experiment.solvent,
      atmosphere: experiment.atmosphere,
      observations: experiment.observations,
      conclusion: experiment.conclusion,
    })
    .select('id, user_id, created_at, updated_at')
    .single();

  if (error || !parent) {
    return { experiment: null, error: mapDataError(error) };
  }

  try {
    const reagentRows = experiment.reagents.map((reagent, position) =>
      toReagentRow(experimentId, ownerId, reagent, position),
    );

    if (reagentRows.length > 0) {
      const { error: reagentError } = await supabase.from('reagents').insert(reagentRows);
      if (reagentError) throw reagentError;
    }

    let productId: string | null = null;
    if (experiment.product) {
      const { data: productRow, error: productError } = await supabase
        .from('products')
        .insert(toProductRow(experimentId, ownerId, experiment.product))
        .select('id')
        .single();
      if (productError) throw productError;
      productId = typeof productRow?.id === 'string' ? productRow.id : null;
    }

    const attachmentRows = [
      ...experiment.attachments.map((attachment) =>
        toAttachmentRow({
          experimentId,
          ownerId,
          productId: null,
          scope: 'experiment',
          attachment,
        }),
      ),
      ...(experiment.product?.productAttachments ?? []).map((attachment) =>
        toAttachmentRow({
          experimentId,
          ownerId,
          productId,
          scope: 'product',
          attachment,
        }),
      ),
    ];

    if (attachmentRows.length > 0) {
      const { error: attachmentError } = await supabase.from('attachments').insert(attachmentRows);
      if (attachmentError) throw attachmentError;
    }

    return {
      experiment: {
        ...experiment,
        id: experimentId,
        ownerId: String(parent.user_id ?? ownerId),
        isShared: false,
        sharedRole: null,
        title: experiment.title.trim(),
        reagents: experiment.reagents.map((reagent, position) => ({
          ...reagent,
          id: String(reagentRows[position]?.id ?? reagent.id),
        })),
        createdAt: String(parent.created_at ?? experiment.createdAt),
        updatedAt: String(parent.updated_at ?? experiment.updatedAt),
      },
      error: null,
    };
  } catch (error) {
    // Компенсация: дочерние строки удалятся каскадом.
    await supabase.from('experiments').delete().eq('id', experimentId).eq('user_id', userId);
    return { experiment: null, error: mapDataError(error) };
  }
}

/**
 * Обновляет эксперимент и синхронизирует реагенты/продукт.
 * Вложения не пересохраняются: они уже лежат в attachments.
 */
export async function updateExperiment(
  userId: string,
  experiment: Experiment,
): Promise<SaveResult> {
  const supabase = getSupabase();
  const experimentId = experiment.id;
  // Для совместной записи ownerId — владелец, а не текущий соавтор.
  const ownerId = experiment.ownerId || userId;

  const { data: parent, error } = await supabase
    .from('experiments')
    .update({
      title: experiment.title.trim(),
      experiment_date: experiment.date,
      status: experiment.status,
      temperature_c: experiment.temperatureC,
      duration_note: experiment.durationNote,
      solvent: experiment.solvent,
      atmosphere: experiment.atmosphere,
      observations: experiment.observations,
      conclusion: experiment.conclusion,
    })
    .eq('id', experimentId)
    // Без .eq('user_id'): соавтор тоже должен сохранять изменения.
    // Доступ проверяет RLS-политика experiments_update_access.
    .select('id, updated_at')
    .maybeSingle();

  if (error) return { experiment: null, error: mapDataError(error) };
  if (!parent) {
    return { experiment: null, error: 'Запись не найдена. Обновите страницу' };
  }

  try {
    const reagentRows = experiment.reagents.map((reagent, position) =>
      toReagentRow(experimentId, ownerId, reagent, position),
    );
    const reagentIds = reagentRows.map((row) => String(row.id));

    if (reagentRows.length > 0) {
      const { error: upsertError } = await supabase
        .from('reagents')
        .upsert(reagentRows, { onConflict: 'id' });
      if (upsertError) throw upsertError;

      const { error: deleteError } = await supabase
        .from('reagents')
        .delete()
        .eq('experiment_id', experimentId)
        .not('id', 'in', `(${reagentIds.map((id) => `"${id}"`).join(',')})`);
      if (deleteError) throw deleteError;
    } else {
      const { error: deleteError } = await supabase
        .from('reagents')
        .delete()
        .eq('experiment_id', experimentId);
      if (deleteError) throw deleteError;
    }

    if (experiment.product) {
      const { error: productError } = await supabase
        .from('products')
        .upsert(toProductRow(experimentId, ownerId, experiment.product), {
          onConflict: 'experiment_id',
        });
      if (productError) throw productError;
    } else {
      const { error: productError } = await supabase
        .from('products')
        .delete()
        .eq('experiment_id', experimentId);
      if (productError) throw productError;
    }

    const isShared = Boolean(ownerId && ownerId !== userId);

    return {
      experiment: {
        ...experiment,
        ownerId,
        isShared,
        sharedRole: isShared ? experiment.sharedRole : null,
        title: experiment.title.trim(),
        reagents: experiment.reagents.map((reagent, position) => ({
          ...reagent,
          id: String(reagentRows[position]?.id ?? reagent.id),
        })),
        updatedAt: String(parent.updated_at ?? new Date().toISOString()),
      },
      error: null,
    };
  } catch (error) {
    return { experiment: null, error: mapDataError(error) };
  }
}

/** Удаляет эксперимент (дочерние строки — каскадом) и его файлы из Storage. */
export async function deleteExperiment(userId: string, experimentId: string): Promise<DeleteResult> {
  const supabase = getSupabase();

  const { data: files } = await supabase
    .from('attachments')
    .select('storage_path')
    .eq('experiment_id', experimentId)
    .eq('user_id', userId);

  const { data: deleted, error } = await supabase
    .from('experiments')
    .delete()
    .eq('id', experimentId)
    .eq('user_id', userId)
    .select('id');

  if (error) return { error: mapDataError(error) };
  if (!deleted || deleted.length === 0) {
    return { error: 'Удалить запись может только владелец' };
  }

  const paths = (files ?? [])
    .map((file) => (typeof file?.storage_path === 'string' ? file.storage_path : ''))
    .filter((path) => path.length > 0);

  if (paths.length > 0) {
    await deleteExperimentFiles(paths);
  }

  return { error: null };
}

/** Создаёт или обновляет строку продукта; нужна перед загрузкой файла продукта. */
export async function ensureProduct(
  experimentId: string,
  ownerId: string,
  product: Product,
): Promise<{ id: string | null; error: string | null }> {
  try {
    const { data, error } = await getSupabase()
      .from('products')
      .upsert(toProductRow(experimentId, ownerId, product), {
        onConflict: 'experiment_id',
      })
      .select('id')
      .single();

    if (error) return { id: null, error: mapDataError(error) };
    return { id: typeof data?.id === 'string' ? data.id : null, error: null };
  } catch (error) {
    return { id: null, error: mapDataError(error) };
  }
}
