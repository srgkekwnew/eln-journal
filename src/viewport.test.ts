import { describe, expect, it } from 'vitest';
import { isMobileWidth, MOBILE_BREAKPOINT, MOBILE_QUERY } from './viewport';

describe('мобильная граница', () => {
  it('считает телефонами экраны уже 768 px', () => {
    expect(isMobileWidth(320)).toBe(true);
    expect(isMobileWidth(375)).toBe(true);
    expect(isMobileWidth(767)).toBe(true);
  });

  it('на 768 px и шире включает две панели', () => {
    expect(isMobileWidth(768)).toBe(false);
    expect(isMobileWidth(1024)).toBe(false);
    expect(isMobileWidth(1440)).toBe(false);
  });

  it('держит CSS-запрос согласованным с границей', () => {
    expect(MOBILE_BREAKPOINT).toBe(768);
    expect(MOBILE_QUERY).toBe('(max-width: 767px)');
  });
});
