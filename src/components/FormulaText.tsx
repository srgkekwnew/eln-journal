import { parseFormula } from '../formula';

interface Props {
  value: string;
  className?: string;
}

/** Брутто-формула с настоящими подстрочными индексами: C9H8O4 → C₉H₈O₄. */
export default function FormulaText({ value, className }: Props) {
  if (value.trim().length === 0) {
    return <span className={className}>—</span>;
  }

  const segments = parseFormula(value);

  return (
    <span className={className}>
      {segments.map((segment, index) =>
        segment.sub ? (
          <sub key={index} className="text-[0.75em] leading-none">
            {segment.text}
          </sub>
        ) : (
          <span key={index}>{segment.text}</span>
        ),
      )}
    </span>
  );
}
