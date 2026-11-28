import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchGhs, ghsSummary, ghsUrl, parseGhs, pictogramProxyUrl } from './ghs';
import { DEFAULT_PUBCHEM_TRANSPORT } from './pubchemTransport';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const payload = {
  Record: {
    Section: [
      {
        TOCHeading: 'Safety and Hazards',
        Section: [
          {
            TOCHeading: 'Hazards Identification',
            Section: [
              {
                TOCHeading: 'GHS Classification',
                Information: [
                  {
                    Name: 'Pictogram(s)',
                    Value: {
                      StringWithMarkup: [
                        {
                          String: '   ',
                          Markup: [
                            {
                              Type: 'Icon',
                              URL: 'https://pubchem.ncbi.nlm.nih.gov/images/ghs/GHS02.svg',
                              Extra: 'Flammable',
                            },
                          ],
                        },
                      ],
                    },
                  },
                  {
                    Name: 'Signal',
                    Value: { StringWithMarkup: [{ String: 'Danger' }] },
                  },
                  {
                    Name: 'GHS Hazard Statements',
                    Value: {
                      StringWithMarkup: [
                        {
                          String:
                            'H225 (100%): Highly flammable liquid and vapour [Danger Flammable liquids]',
                        },
                        { String: 'H319: Causes serious eye irritation [Warning Eye irritation]' },
                      ],
                    },
                  },
                ],
              },
            ],
          },
        ],
      },
    ],
  },
};

describe('parseGhs', () => {
  it('достаёт сигнал, пиктограммы и H-фразы', () => {
    const info = parseGhs(payload);

    expect(info).not.toBeNull();
    expect(info?.signal).toBe('Danger');
    expect(info?.pictograms).toEqual([
      { url: 'https://pubchem.ncbi.nlm.nih.gov/images/ghs/GHS02.svg', label: 'Flammable' },
    ]);
    expect(info?.statements).toHaveLength(2);
  });

  it('возвращает null, если классификации нет', () => {
    expect(parseGhs(null)).toBeNull();
    expect(parseGhs({ Record: { Section: [] } })).toBeNull();
    expect(parseGhs({ Record: { Section: [{ TOCHeading: 'GHS Classification' }] } })).toBeNull();
  });
});

describe('ghsSummary', () => {
  it('переводит сигнал и известную H-фразу', () => {
    const summary = ghsSummary({
      signal: 'Danger',
      pictograms: [],
      statements: ['H225 (100%): Highly flammable liquid and vapour [Danger Flammable liquids]'],
    });

    expect(summary).toBe('Опасно: легковоспламеняющаяся жидкость');
  });

  it('использует предупреждение для Warning', () => {
    const summary = ghsSummary({
      signal: 'Warning',
      pictograms: [],
      statements: ['H302: Harmful if swallowed [Warning Acute toxicity, oral]'],
    });

    expect(summary).toBe('Внимание: вредно при проглатывании');
  });

  it('возвращает null без данных', () => {
    expect(ghsSummary({ signal: null, pictograms: [], statements: [] })).toBeNull();
  });
});

describe('URL', () => {
  it('в dev-режиме строит адрес GHS через прокси', () => {
    expect(ghsUrl(2244, 'proxy')).toBe(
      '/pugview/data/compound/2244/JSON?heading=GHS+Classification',
    );
    expect(DEFAULT_PUBCHEM_TRANSPORT).toBe('proxy');
  });

  it('в production строит абсолютный адрес PUG View', () => {
    expect(ghsUrl(2244, 'direct')).toBe(
      'https://pubchem.ncbi.nlm.nih.gov/rest/pug_view/data/compound/2244/JSON?heading=GHS+Classification',
    );
  });

  it('переводит картинку пиктограммы на прокси', () => {
    expect(
      pictogramProxyUrl('https://pubchem.ncbi.nlm.nih.gov/images/ghs/GHS07.svg', 'proxy'),
    ).toBe('/ghs-img/ghs/GHS07.svg');
  });

  it('в production оставляет картинку пиктограммы абсолютной', () => {
    expect(
      pictogramProxyUrl('https://pubchem.ncbi.nlm.nih.gov/images/ghs/GHS07.svg', 'direct'),
    ).toBe('https://pubchem.ncbi.nlm.nih.gov/images/ghs/GHS07.svg');
  });
});

describe('fetchGhs', () => {
  it('в production-режиме запрашивает PUG View напрямую', async () => {
    const fetchMock = vi.fn(
      async (_url: string) =>
        new Response(JSON.stringify(payload), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
    );
    vi.stubGlobal('fetch', fetchMock);

    const info = await fetchGhs(2244, undefined, 'direct');

    expect(info?.signal).toBe('Danger');
    expect(String(fetchMock.mock.calls[0]?.[0])).toBe(
      'https://pubchem.ncbi.nlm.nih.gov/rest/pug_view/data/compound/2244/JSON?heading=GHS+Classification',
    );
  });
});
