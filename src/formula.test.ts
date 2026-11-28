import { describe, expect, it } from 'vitest';
import { parseFormula } from './formula';

describe('parseFormula', () => {
  it('делает цифры подстрочными после букв', () => {
    expect(parseFormula('C9H8O4')).toEqual([
      { text: 'C', sub: false },
      { text: '9', sub: true },
      { text: 'H', sub: false },
      { text: '8', sub: true },
      { text: 'O', sub: false },
      { text: '4', sub: true },
    ]);
  });

  it('объединяет соседние цифры в один индекс', () => {
    expect(parseFormula('C12H22O11')).toEqual([
      { text: 'C', sub: false },
      { text: '12', sub: true },
      { text: 'H', sub: false },
      { text: '22', sub: true },
      { text: 'O', sub: false },
      { text: '11', sub: true },
    ]);
  });

  it('работает со скобками', () => {
    expect(parseFormula('Ca(OH)2')).toEqual([
      { text: 'Ca(OH)', sub: false },
      { text: '2', sub: true },
    ]);
  });

  it('оставляет обычными цифры в начале (коэффициент) и буквы без индексов', () => {
    expect(parseFormula('2H2O')).toEqual([
      { text: '2H', sub: false },
      { text: '2', sub: true },
      { text: 'O', sub: false },
    ]);
  });

  it('возвращает пустой массив для пустой строки', () => {
    expect(parseFormula('')).toEqual([]);
  });
});
