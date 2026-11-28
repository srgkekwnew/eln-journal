import { ATOMIC_WEIGHTS } from './elements';

function isUpper(char: string): boolean {
  return char >= 'A' && char <= 'Z';
}

function isLower(char: string): boolean {
  return char >= 'a' && char <= 'z';
}

function isDigit(char: string): boolean {
  return char >= '0' && char <= '9';
}

/** Разбирает одну часть формулы (без гидратных точек) и возвращает массу. */
function parsePart(input: string): number | null {
  let index = 0;
  let valid = true;

  function readNumber(): number {
    let digits = '';
    while (index < input.length && isDigit(input[index])) {
      digits += input[index];
      index += 1;
    }
    return digits.length > 0 ? Number(digits) : 1;
  }

  function readGroup(): number {
    let total = 0;

    while (index < input.length && valid) {
      const char = input[index];

      if (char === '(' || char === '[') {
        const closing = char === '(' ? ')' : ']';
        index += 1;
        const inner = readGroup();
        if (!valid || input[index] !== closing) {
          valid = false;
          break;
        }
        index += 1;
        total += inner * readNumber();
        continue;
      }

      if (char === ')' || char === ']') {
        // Закрывающую скобку обрабатывает вызывающий уровень.
        break;
      }

      if (isUpper(char)) {
        let symbol = char;
        index += 1;
        if (index < input.length && isLower(input[index])) {
          symbol += input[index];
          index += 1;
        }

        const weight = ATOMIC_WEIGHTS[symbol];
        if (weight === undefined) {
          valid = false;
          break;
        }

        total += weight * readNumber();
        continue;
      }

      valid = false;
      break;
    }

    return total;
  }

  const mass = readGroup();
  if (!valid || index !== input.length || mass <= 0) return null;
  return mass;
}

/**
 * Считает молярную массу по брутто-формуле без обращения к сети.
 * Поддерживает скобки и гидраты: H2SO4, C9H8O4, Ca(OH)2, CuSO4·5H2O.
 * Возвращает null, если формула записана не по правилам.
 */
export function molarMassFromFormula(formula: string): number | null {
  const normalized = formula.replace(/\s+/g, '').replace(/[·*•]/g, '·');
  if (normalized.length === 0) return null;

  const parts = normalized.split('·');
  let total = 0;

  for (const part of parts) {
    const match = /^(\d+)(.*)$/.exec(part);
    const coefficient = match ? Number(match[1]) : 1;
    const body = match ? match[2] : part;

    if (body.length === 0) return null;

    const mass = parsePart(body);
    if (mass === null) return null;

    total += coefficient * mass;
  }

  return Math.round(total * 100) / 100;
}
