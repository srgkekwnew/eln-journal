import { describe, expect, it } from 'vitest';
import { ghsSummary, ghsUrl, parseGhs, pictogramProxyUrl } from './ghs';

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
  it('строит адрес GHS через прокси', () => {
    expect(ghsUrl(2244)).toBe('/pugview/data/compound/2244/JSON?heading=GHS+Classification');
  });

  it('переводит картинку пиктограммы на прокси', () => {
    expect(
      pictogramProxyUrl('https://pubchem.ncbi.nlm.nih.gov/images/ghs/GHS07.svg'),
    ).toBe('/ghs-img/ghs/GHS07.svg');
  });
});
