export function numberToString(value: number | null): string {
  return value === null || !Number.isFinite(value) ? '' : String(value);
}

export function toNumberOrNull(raw: string): number | null {
  const trimmed = raw.trim().replace(',', '.');
  if (trimmed === '') return null;
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? parsed : null;
}
