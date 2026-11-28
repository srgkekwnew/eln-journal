import { describe, expect, it } from 'vitest';
import { molarMassFromFormula } from './molarMass';

describe('molarMassFromFormula', () => {
  it('считает простые формулы', () => {
    expect(molarMassFromFormula('H2O')).toBe(18.02);
    expect(molarMassFromFormula('CO2')).toBe(44.01);
  });

  it('считает H2SO4', () => {
    expect(molarMassFromFormula('H2SO4')).toBe(98.08);
  });

  it('считает аспирин', () => {
    expect(molarMassFromFormula('C9H8O4')).toBe(180.16);
  });

  it('понимает скобки', () => {
    expect(molarMassFromFormula('Ca(OH)2')).toBe(74.09);
  });

  it('понимает гидраты', () => {
    expect(molarMassFromFormula('CuSO4·5H2O')).toBe(249.68);
    expect(molarMassFromFormula('CuSO4*5H2O')).toBe(249.68);
  });

  it('игнорирует пробелы', () => {
    expect(molarMassFromFormula(' H2 SO4 ')).toBe(98.08);
  });

  it('возвращает null для некорректной записи', () => {
    expect(molarMassFromFormula('')).toBeNull();
    expect(molarMassFromFormula('Xx2O')).toBeNull();
    expect(molarMassFromFormula('H2SO4)')).toBeNull();
    expect(molarMassFromFormula('2')).toBeNull();
    expect(molarMassFromFormula('H--O')).toBeNull();
  });
});
