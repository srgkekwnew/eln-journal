import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  compoundUrl,
  isValidCas,
  lookupCompoundByCas,
  propertiesUrl,
  structureUrl,
} from './pubchem';
import { DEFAULT_PUBCHEM_TRANSPORT } from './pubchemTransport';

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('isValidCas', () => {
  it('принимает корректные номера', () => {
    expect(isValidCas('50-78-2')).toBe(true);
    expect(isValidCas(' 64-17-5 ')).toBe(true);
  });

  it('отклоняет мусор', () => {
    expect(isValidCas('50-78')).toBe(false);
    expect(isValidCas('aspirin')).toBe(false);
    expect(isValidCas('')).toBe(false);
  });
});

describe('URL', () => {
  it('в dev-режиме строит адрес свойств через прокси', () => {
    expect(propertiesUrl('50-78-2', 'proxy')).toBe(
      '/pubchem/compound/name/50-78-2/property/MolecularFormula,MolecularWeight/JSON',
    );
  });

  it('в production строит абсолютный адрес свойств PubChem', () => {
    expect(propertiesUrl('50-78-2', 'direct')).toBe(
      'https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/name/50-78-2/property/MolecularFormula,MolecularWeight/JSON',
    );
  });

  it('по умолчанию в тестах (как в dev) использует прокси', () => {
    expect(DEFAULT_PUBCHEM_TRANSPORT).toBe('proxy');
    expect(propertiesUrl('50-78-2')).toMatch(/^\/pubchem\//);
  });

  it('строит адрес 2D-структуры по CID через прокси', () => {
    expect(structureUrl(2244, 300, 'proxy')).toBe(
      '/pubchem/compound/cid/2244/PNG?record_type=2d&image_size=300x300',
    );
  });

  it('в production строит абсолютный адрес 2D-структуры', () => {
    expect(structureUrl(2244, 150, 'direct')).toBe(
      'https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/cid/2244/PNG?record_type=2d&image_size=150x150',
    );
  });

  it('строит ссылку на страницу соединения в PubChem', () => {
    expect(compoundUrl(2244)).toBe('https://pubchem.ncbi.nlm.nih.gov/compound/2244');
  });
});

describe('lookupCompoundByCas', () => {
  it('возвращает формулу, массу и CID', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        jsonResponse({
          PropertyTable: {
            Properties: [{ CID: 2244, MolecularFormula: 'C9H8O4', MolecularWeight: '180.16' }],
          },
        }),
      ),
    );

    const result = await lookupCompoundByCas('50-78-2');

    expect(result).toEqual({
      status: 'ok',
      compound: { cid: 2244, formula: 'C9H8O4', molarMass: 180.16 },
    });
  });

  it('в production-режиме запрашивает PubChem напрямую', async () => {
    const fetchMock = vi.fn(async (_url: string) =>
      jsonResponse({
        PropertyTable: {
          Properties: [{ CID: 2244, MolecularFormula: 'C9H8O4', MolecularWeight: '180.16' }],
        },
      }),
    );
    vi.stubGlobal('fetch', fetchMock);

    const result = await lookupCompoundByCas('50-78-2', undefined, 'direct');

    expect(result.status).toBe('ok');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(String(fetchMock.mock.calls[0]?.[0])).toBe(
      'https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/name/50-78-2/property/MolecularFormula,MolecularWeight/JSON',
    );
  });

  it('сообщает, что вещество не найдено', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => jsonResponse({ Fault: { Message: 'PUGREST.NotFound' } }, 404)),
    );

    const result = await lookupCompoundByCas('00-00-1');

    expect(result.status).toBe('not-found');
  });

  it('не бросает исключение при ошибке сети', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new Error('network down');
      }),
    );

    const result = await lookupCompoundByCas('50-78-2');

    expect(result.status).toBe('error');
    if (result.status === 'error') {
      expect(result.message).toContain('PubChem недоступен');
    }
  });

  it('не делает запрос для неверного формата CAS', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    const result = await lookupCompoundByCas('не-cas');

    expect(result.status).toBe('not-found');
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
