import { describe, expect, it } from 'vitest';
import { createExperiment as makeExperiment, createReagent } from './factory';
import {
  isExperiment,
  mapAttachmentRow,
  mapDataError,
  mapExperimentRow,
  mapReagentRow,
  mapShareStatus,
  normalizeAttachment,
  normalizeExperiment,
  toAttachmentRow,
  toProductRow,
  toReagentRow,
  type ExperimentRow,
} from './storage';

const OWNER_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const COLLEAGUE_ID = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const REAGENT_ID_1 = '11111111-1111-4111-8111-111111111111';
const REAGENT_ID_2 = '22222222-2222-4222-8222-222222222222';
const PRODUCT_ID = '33333333-3333-4333-8333-333333333333';
const EXPERIMENT_ID = '44444444-4444-4444-8444-444444444444';
const ATTACHMENT_ID = '55555555-5555-4555-8555-555555555555';

function row(): ExperimentRow {
  return {
    id: EXPERIMENT_ID,
    user_id: OWNER_ID,
    title: 'Синтез аспирина',
    experiment_date: '2026-11-12',
    status: 'done',
    temperature_c: '70',
    duration_note: '20 мин',
    solvent: 'уксусный ангидрид',
    atmosphere: 'Ar',
    observations: 'Выпал осадок',
    conclusion: '7.5 г',
    created_at: '2026-11-12T11:58:03.112Z',
    updated_at: '2026-11-12T14:31:47.905Z',
    reagents: [
      {
        id: REAGENT_ID_2,
        position: 1,
        formula: 'C4H6O3',
        cas: '108-24-7',
        pubchem_cid: 7918,
        mass: '5.36',
        mass_unit: 'g',
        molar_mass: '102.09',
        density: null,
        volume: null,
        volume_unit: 'ml',
        concentration: null,
        concentration_unit: 'mol/l',
        equivalents: 1.05,
        is_base: false,
        is_catalyst: false,
      },
      {
        id: REAGENT_ID_1,
        position: 0,
        formula: 'C7H6O3',
        cas: '69-72-7',
        pubchem_cid: '338',
        mass: 6.906,
        mass_unit: 'g',
        molar_mass: 138.12,
        density: null,
        volume: null,
        volume_unit: 'ml',
        concentration: null,
        concentration_unit: 'mol/l',
        equivalents: 1,
        is_base: false,
        is_catalyst: false,
      },
    ],
    products: [
      {
        id: PRODUCT_ID,
        formula: 'C9H8O4',
        cas: '50-78-2',
        pubchem_cid: 2244,
        molar_mass: '180.16',
        actual_yield: '7.5',
        actual_yield_unit: 'g',
      },
    ],
    attachments: [
      {
        id: ATTACHMENT_ID,
        product_id: null,
        scope: 'experiment',
        name: 'setup.png',
        mime: 'image/png',
        size_bytes: '1024',
        storage_path: `${EXPERIMENT_ID}/setup.png`,
        added_at: '2026-11-12T12:05:41.000Z',
      },
      {
        id: '66666666-6666-4666-8666-666666666666',
        product_id: PRODUCT_ID,
        scope: 'product',
        name: 'nmr.pdf',
        mime: 'application/pdf',
        size_bytes: 2048,
        storage_path: `${EXPERIMENT_ID}/nmr.pdf`,
        added_at: '2026-11-12T14:22:05.000Z',
      },
    ],
  };
}

describe('маппинг строк Supabase → модель', () => {
  it('преобразует строку эксперимента и числовые строки PostgREST', () => {
    const experiment = mapExperimentRow(row());

    expect(experiment.id).toBe(EXPERIMENT_ID);
    expect(experiment.title).toBe('Синтез аспирина');
    expect(experiment.date).toBe('2026-11-12');
    expect(experiment.status).toBe('done');
    expect(experiment.temperatureC).toBe(70);
    expect(experiment.createdAt).toBe('2026-11-12T11:58:03.112Z');
    expect(experiment.updatedAt).toBe('2026-11-12T14:31:47.905Z');
    expect(experiment.ownerId).toBe(OWNER_ID);
    expect(experiment.isShared).toBe(false);
  });

  it('помечает чужую запись как совместную', () => {
    const experiment = mapExperimentRow(row(), COLLEAGUE_ID);

    expect(experiment.ownerId).toBe(OWNER_ID);
    expect(experiment.isShared).toBe(true);
  });

  it('не считает запись совместной для её владельца', () => {
    const experiment = mapExperimentRow(row(), OWNER_ID);

    expect(experiment.isShared).toBe(false);
    expect(experiment.sharedRole).toBeNull();
  });

  it('читает роль viewer из experiment_collaborators', () => {
    const experiment = mapExperimentRow(
      {
        ...row(),
        experiment_collaborators: [{ user_id: COLLEAGUE_ID, role: 'viewer' }],
      },
      COLLEAGUE_ID,
    );

    expect(experiment.isShared).toBe(true);
    expect(experiment.sharedRole).toBe('viewer');
  });

  it('читает роль editor из experiment_collaborators', () => {
    const experiment = mapExperimentRow(
      {
        ...row(),
        experiment_collaborators: [{ user_id: COLLEAGUE_ID, role: 'editor' }],
      },
      COLLEAGUE_ID,
    );

    expect(experiment.isShared).toBe(true);
    expect(experiment.sharedRole).toBe('editor');
  });

  it('не берёт роль другого соавтора, если я владелец', () => {
    const experiment = mapExperimentRow(
      {
        ...row(),
        experiment_collaborators: [{ user_id: COLLEAGUE_ID, role: 'viewer' }],
      },
      OWNER_ID,
    );

    expect(experiment.isShared).toBe(false);
    expect(experiment.sharedRole).toBeNull();
  });

  it('неизвестную роль у совместной записи считает editor', () => {
    const experiment = mapExperimentRow(
      {
        ...row(),
        experiment_collaborators: [{ user_id: COLLEAGUE_ID, role: null }],
      },
      COLLEAGUE_ID,
    );

    expect(experiment.sharedRole).toBe('editor');
  });

  it('сортирует реагенты по position, а не по порядку ответа', () => {
    const experiment = mapExperimentRow(row());

    expect(experiment.reagents.map((reagent) => reagent.id)).toEqual([
      REAGENT_ID_1,
      REAGENT_ID_2,
    ]);
    expect(experiment.reagents[0].mass).toBe(6.906);
    expect(experiment.reagents[0].pubchemCid).toBe(338);
    expect(experiment.reagents[1].equivalents).toBe(1.05);
  });

  it('раскладывает вложения по scope и сохраняет путь в Storage', () => {
    const experiment = mapExperimentRow(row());

    expect(experiment.attachments).toHaveLength(1);
    expect(experiment.attachments[0].id).toBe(ATTACHMENT_ID);
    expect(experiment.attachments[0].size).toBe(1024);
    expect(experiment.attachments[0].storagePath).toBe(`${EXPERIMENT_ID}/setup.png`);

    expect(experiment.product?.productAttachments).toHaveLength(1);
    expect(experiment.product?.productAttachments[0].name).toBe('nmr.pdf');
    expect(experiment.product?.molarMass).toBe(180.16);
    expect(experiment.product?.actualYield).toBe(7.5);
  });

  it('понимает продукт и как объект (связь 1:1), и как массив', () => {
    const raw = row();
    const product = Array.isArray(raw.products) ? raw.products[0] : raw.products;
    const experiment = mapExperimentRow({ ...raw, products: product });

    expect(experiment.product?.formula).toBe('C9H8O4');
    expect(experiment.product?.productAttachments).toHaveLength(1);
  });

  it('маппит реагент и вложение по отдельности', () => {
    const raw = row();
    const reagent = mapReagentRow(raw.reagents![0]);
    const attachment = mapAttachmentRow(raw.attachments![0]);

    expect(reagent.formula).toBe('C4H6O3');
    expect(reagent.mass).toBe(5.36);
    expect(attachment.storagePath).toBe(`${EXPERIMENT_ID}/setup.png`);
  });

  it('подставляет безопасные значения вместо пустых полей', () => {
    const experiment = mapExperimentRow({
      ...row(),
      title: null,
      experiment_date: null,
      status: 'unknown',
      temperature_c: null,
      reagents: null,
      products: null,
      attachments: null,
    });

    expect(experiment.title).toBe('');
    expect(experiment.date).toBe('');
    expect(experiment.status).toBe('draft');
    expect(experiment.temperatureC).toBeNull();
    expect(experiment.reagents).toEqual([]);
    expect(experiment.product).toBeNull();
    expect(experiment.attachments).toEqual([]);
  });

  it('не теряет storagePath при нормализации вложения', () => {
    expect(normalizeAttachment({ id: 'a', storagePath: 'u/e/a' }).storagePath).toBe('u/e/a');
    expect(normalizeAttachment({ id: 'a' }).storagePath).toBeUndefined();
  });
});

describe('нормализация старых и неполных записей', () => {
  it('чинит статус, единицы и отсутствующие поля', () => {
    const source = makeExperiment(OWNER_ID);
    source.status = 'unknown' as never;
    source.observations = 42 as never;
    source.isShared = true;
    source.reagents = [
      {
        ...createReagent(),
        formula: 'H2O',
        massUnit: 'литр' as never,
        volumeUnit: 'gal' as never,
      },
    ];

    const normalized = normalizeExperiment(source);

    expect(normalized.status).toBe('draft');
    expect(normalized.observations).toBe('');
    expect(normalized.ownerId).toBe(OWNER_ID);
    expect(normalized.isShared).toBe(true);
    expect(normalized.sharedRole).toBe('editor');
    expect(normalized.reagents[0].massUnit).toBe('g');
    expect(normalized.reagents[0].volumeUnit).toBe('ml');
    expect(normalized.reagents[0].formula).toBe('H2O');
  });

  it('отличает запись от мусора', () => {
    expect(isExperiment(makeExperiment())).toBe(true);
    expect(isExperiment({ id: 'x' })).toBe(false);
    expect(isExperiment(null)).toBe(false);
  });

  it('нормализует sharedRole и не оставляет роль у своей записи', () => {
    const shared = makeExperiment(OWNER_ID);
    shared.isShared = true;
    shared.sharedRole = 'viewer';
    expect(normalizeExperiment(shared).sharedRole).toBe('viewer');

    const invalid = makeExperiment(OWNER_ID);
    invalid.isShared = true;
    invalid.sharedRole = 'admin' as never;
    expect(normalizeExperiment(invalid).sharedRole).toBe('editor');

    const own = makeExperiment(OWNER_ID);
    own.isShared = false;
    own.sharedRole = 'viewer';
    expect(normalizeExperiment(own).sharedRole).toBeNull();
  });
});

describe('маппинг модели → строки Supabase', () => {
  it('сохраняет uuid реагента и выставляет position', () => {
    const reagent = { ...createReagent(), id: REAGENT_ID_1, formula: 'H2O' };
    const row = toReagentRow(EXPERIMENT_ID, OWNER_ID, reagent, 3);

    expect(row.id).toBe(REAGENT_ID_1);
    expect(row.user_id).toBe(OWNER_ID);
    expect(row.experiment_id).toBe(EXPERIMENT_ID);
    expect(row.position).toBe(3);
    expect(row.formula).toBe('H2O');
    expect(row.mass_unit).toBe('g');
  });

  it('не отправляет в базу вычисляемые поля', () => {
    const row = toProductRow(EXPERIMENT_ID, OWNER_ID, {
      formula: 'C9H8O4',
      cas: '50-78-2',
      pubchemCid: 2244,
      molarMass: 180.16,
      actualYield: 7.5,
      actualYieldUnit: 'g',
      productAttachments: [],
    });

    expect(row).toMatchObject({
      user_id: OWNER_ID,
      experiment_id: EXPERIMENT_ID,
      formula: 'C9H8O4',
      actual_yield: 7.5,
      actual_yield_unit: 'g',
    });
    expect(row).not.toHaveProperty('theoreticalYield');
  });

  it('требует storage_path для строки вложения', () => {
    expect(() =>
      toAttachmentRow({
        experimentId: EXPERIMENT_ID,
        ownerId: OWNER_ID,
        productId: null,
        scope: 'experiment',
        attachment: {
          id: ATTACHMENT_ID,
          name: 'file.pdf',
          mime: 'application/pdf',
          size: 10,
          addedAt: '2026-11-12T10:00:00.000Z',
        },
      }),
    ).toThrow('путь');

    const result = toAttachmentRow({
      experimentId: EXPERIMENT_ID,
      ownerId: OWNER_ID,
      productId: PRODUCT_ID,
      scope: 'product',
      attachment: {
        id: ATTACHMENT_ID,
        name: 'file.pdf',
        mime: 'application/pdf',
        size: 10,
        addedAt: '2026-11-12T10:00:00.000Z',
        storagePath: `${EXPERIMENT_ID}/file.pdf`,
      },
    });

    expect(result).toMatchObject({
      user_id: OWNER_ID,
      experiment_id: EXPERIMENT_ID,
      product_id: PRODUCT_ID,
      scope: 'product',
      storage_path: `${EXPERIMENT_ID}/file.pdf`,
    });
  });
});

describe('ошибки Supabase → текст для пользователя', () => {
  it('объясняет отсутствие сети', () => {
    expect(mapDataError({ message: 'Failed to fetch' })).toContain('Нет связи с сервером');
  });

  it('объясняет отказ RLS', () => {
    expect(mapDataError({ code: '42501', message: 'permission denied' })).toContain(
      'Нет доступа к данным',
    );
  });

  it('объясняет нарушение ограничений', () => {
    expect(mapDataError({ code: '23514' })).toContain('проверку');
    expect(mapDataError({ code: '23503' })).toContain('Связанная запись');
    expect(mapDataError({ code: '23505' })).toContain('уже существует');
  });

  it('использует запасной текст для неизвестной ошибки', () => {
    expect(mapDataError({ code: 'XX000' }, 'Свой текст')).toBe('Свой текст');
  });

  it('подсказывает применить 04_collaboration.sql, если RPC не найдена', () => {
    expect(mapDataError({ code: 'PGRST202' })).toContain('04_collaboration.sql');
  });

  it('подсказывает применить 05_roles.sql, если нет колонки role', () => {
    expect(
      mapDataError({
        code: '42703',
        message: 'column experiment_collaborators.role does not exist',
      }),
    ).toContain('05_roles.sql');
  });
});

describe('приглашение соавтора: коды RPC → сообщения', () => {
  it('успех и повторное приглашение — зелёные сообщения', () => {
    expect(mapShareStatus('ok', ' Boris@Example.Test ').success).toContain(
      'boris@example.test',
    );
    expect(mapShareStatus('already_shared', 'boris@example.test').success).toContain(
      'уже есть доступ',
    );
  });

  it('различает выдачу прав viewer и editor', () => {
    expect(mapShareStatus('ok', 'boris@example.test', 'viewer').success).toContain(
      'только просматривать',
    );
    expect(mapShareStatus('ok', 'boris@example.test', 'editor').success).toContain(
      'редактировать',
    );
  });

  it('сообщает об изменении роли при повторном приглашении', () => {
    expect(mapShareStatus('updated', 'boris@example.test', 'viewer').success).toContain(
      'Права обновлены',
    );
    expect(mapShareStatus('updated', 'boris@example.test', 'viewer').success).toContain(
      'только просматривать',
    );
    expect(mapShareStatus('updated', 'boris@example.test', 'editor').success).toContain(
      'редактировать',
    );
  });

  it('объясняет неверную роль', () => {
    expect(mapShareStatus('invalid_role', 'boris@example.test').error).toContain(
      'уровень доступа',
    );
  });

  it('ненайденный пользователь — ошибка', () => {
    const result = mapShareStatus('user_not_found', 'nobody@example.test');

    expect(result.success).toBeNull();
    expect(result.error).toContain('не найден');
  });

  it('своя запись и чужая запись — ошибки', () => {
    expect(mapShareStatus('self', 'anna@example.test').error).toContain('собственный');
    expect(mapShareStatus('not_owner', 'anna@example.test').error).toContain('владелец');
  });

  it('неизвестный код не оставляет пользователя без сообщения', () => {
    expect(mapShareStatus('something_new', 'anna@example.test').error).toBeTruthy();
  });
});
