export interface FormulaSegment {
  text: string;
  sub: boolean;
}

const LETTER_OR_GROUP_END = /[A-Za-z)\]]/;

/**
 * Разбивает брутто-формулу на обычные фрагменты и подстрочные индексы.
 * Индексом считаются цифры после буквы или закрывающей скобки: C9H8O4 → C₉H₈O₄.
 * Цифры в начале строки (коэффициент) остаются обычными.
 */
export function parseFormula(input: string): FormulaSegment[] {
  const segments: FormulaSegment[] = [];
  let buffer = '';
  let subscript: boolean = false;

  const push = () => {
    if (buffer.length > 0) {
      segments.push({ text: buffer, sub: subscript });
      buffer = '';
    }
  };

  for (let index = 0; index < input.length; index += 1) {
    const char = input[index];
    const isDigit = char >= '0' && char <= '9';
    const previous = index > 0 ? input[index - 1] : '';
    const previousIsDigit = previous >= '0' && previous <= '9';
    // Продолжаем индекс, если предыдущий символ — буква/скобка или мы уже внутри индекса.
    const nextSubscript: boolean =
      isDigit && (LETTER_OR_GROUP_END.test(previous) || (subscript && previousIsDigit));

    if (nextSubscript !== subscript) {
      push();
      subscript = nextSubscript;
    }

    buffer += char;
  }

  push();
  return segments;
}

/** Простая текстовая форма для aria-label и тестов. */
export function formulaToPlain(input: string): string {
  return input;
}
