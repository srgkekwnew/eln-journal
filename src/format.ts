/** '2026-11-10' → '10.11.2026'. */
export function formatDate(isoDate: string): string {
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  const [year, month, day] = parts;
  return `${day}.${month}.${year}`;
}

/** ISO-момент → '10.11.2026, 19:30'. */
export function formatDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString('ru-RU', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function truncate(text: string, max = 90): string {
  const single = text.trim().replace(/\s+/g, ' ');
  if (single.length <= max) return single;
  return `${single.slice(0, max - 1)}…`;
}
