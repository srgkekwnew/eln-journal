export type Status = 'draft' | 'in_progress' | 'done';
export type StatusFilter = 'all' | Status;

/** Уровень доступа к чужой записи. Владелец не имеет строки-приглашения. */
export type ShareRole = 'viewer' | 'editor';

export type MassUnit = 'g' | 'mg' | 'kg';
export type VolumeUnit = 'ml' | 'l';
export type ConcUnit = 'mol/l' | 'mmol/l';

/** Реагент в таблице эксперимента. */
export interface Reagent {
  id: string;
  /** Брутто-формула, вводится вручную (на этапе B может быть подставлена из PubChem). */
  formula: string;
  /** CAS RN, опционально. */
  cas: string;
  /** Идентификатор соединения в PubChem — основа для 2D-структуры. */
  pubchemCid: number | null;
  mass: number | null;
  massUnit: MassUnit;
  /** Молярная масса, г/моль. */
  molarMass: number | null;
  /** Плотность, г/мл. */
  density: number | null;
  volume: number | null;
  volumeUnit: VolumeUnit;
  concentration: number | null;
  concentrationUnit: ConcUnit;
  /** Молярное соотношение, вводится вручную. */
  equivalents: number | null;
  /** Опорный реагент: эквивалент = 1.00. */
  isBase: boolean;
  /** Катализатор: не участвует в стехиометрии. */
  isCatalyst: boolean;
}

/** Целевой продукт и его выход. */
export interface Product {
  formula: string;
  cas: string;
  pubchemCid: number | null;
  molarMass: number | null;
  /** Практический выход в единицах actualYieldUnit. */
  actualYield: number | null;
  actualYieldUnit: MassUnit;
  /** Спектры и другие файлы анализа продукта. */
  productAttachments: AttachmentMeta[];
}

/** Метаданные приложенного файла; содержимое лежит в Supabase Storage. */
export interface AttachmentMeta {
  /** id строки в таблице attachments и часть пути в бакете. */
  id: string;
  name: string;
  mime: string;
  size: number;
  addedAt: string;
  /** Путь в бакете attachments; заполняется после загрузки файла. */
  storagePath?: string;
}

/** Запись лабораторного журнала. */
export interface Experiment {
  id: string;
  /**
   * `auth.users.id` владельца записи. У нового черновика — id текущего
   * пользователя; у совместной записи отличается от текущего пользователя.
   */
  ownerId: string;
  /** Запись принадлежит другому пользователю и открыта мне как соавтору. */
  isShared: boolean;
  /**
   * Роль в чужой записи: viewer — только чтение, editor — чтение и запись.
   * У собственной записи и нового черновика — null.
   */
  sharedRole: ShareRole | null;
  title: string;
  /** Дата опыта, 'YYYY-MM-DD'. */
  date: string;
  status: Status;
  temperatureC: number | null;
  durationNote: string;
  solvent: string;
  atmosphere: string;
  observations: string;
  conclusion: string;
  reagents: Reagent[];
  product: Product | null;
  attachments: AttachmentMeta[];
  createdAt: string;
  updatedAt: string;
}
