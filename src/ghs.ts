import {
  DEFAULT_PUBCHEM_TRANSPORT,
  PUBCHEM_ORIGIN,
  type PubchemTransport,
} from './pubchemTransport';

export interface GhsPictogram {
  url: string;
  label: string;
}

export interface GhsInfo {
  signal: string | null;
  pictograms: GhsPictogram[];
  statements: string[];
}

interface Markup {
  Type?: string;
  URL?: string;
  Extra?: string;
}

interface StringWithMarkup {
  String?: string;
  Markup?: Markup[];
}

interface SectionNode {
  TOCHeading?: string;
  Section?: SectionNode[];
  Information?: Array<{
    Name?: string;
    Value?: { StringWithMarkup?: StringWithMarkup[] };
  }>;
}

/**
 * Адрес GHS-классификации: через прокси Vite в dev-режиме или напрямую
 * в production-сборке (PubChem отдаёт `Access-Control-Allow-Origin: *`).
 */
export function ghsUrl(cid: number, transport: PubchemTransport = DEFAULT_PUBCHEM_TRANSPORT): string {
  const path = `/data/compound/${cid}/JSON?heading=GHS+Classification`;
  return transport === 'direct' ? `${PUBCHEM_ORIGIN}/rest/pug_view${path}` : `/pugview${path}`;
}

/** PubChem отдаёт абсолютные ссылки на SVG — переводим их на наш прокси или оставляем абсолютными. */
export function pictogramProxyUrl(
  url: string,
  transport: PubchemTransport = DEFAULT_PUBCHEM_TRANSPORT,
): string {
  try {
    const parsed = new URL(url, PUBCHEM_ORIGIN);
    if (transport === 'direct') return `${PUBCHEM_ORIGIN}${parsed.pathname}`;
    return `/ghs-img${parsed.pathname.replace(/^\/images/, '')}`;
  } catch {
    return url;
  }
}

function findSection(node: SectionNode, heading: string): SectionNode | null {
  if (node.TOCHeading === heading) return node;
  for (const child of node.Section ?? []) {
    const found = findSection(child, heading);
    if (found) return found;
  }
  return null;
}

export function parseGhs(payload: unknown): GhsInfo | null {
  const record = (payload as { Record?: SectionNode } | null)?.Record;
  if (!record) return null;

  const section = findSection(record, 'GHS Classification');
  if (!section?.Information) return null;

  let signal: string | null = null;
  const pictograms = new Map<string, GhsPictogram>();
  const statements: string[] = [];

  for (const entry of section.Information) {
    const name = entry.Name ?? '';
    const values = entry.Value?.StringWithMarkup ?? [];

    if (name === 'Signal' && signal === null) {
      const value = values[0]?.String?.trim();
      if (value) signal = value;
    }

    if (name === 'Pictogram(s)') {
      for (const value of values) {
        for (const markup of value.Markup ?? []) {
          if (markup.Type === 'Icon' && markup.URL && !pictograms.has(markup.URL)) {
            pictograms.set(markup.URL, { url: markup.URL, label: markup.Extra ?? 'GHS' });
          }
        }
      }
    }

    if (name === 'GHS Hazard Statements') {
      for (const value of values) {
        const text = value.String?.trim();
        if (text && !statements.includes(text)) statements.push(text);
      }
    }
  }

  if (signal === null && pictograms.size === 0 && statements.length === 0) return null;

  return {
    signal,
    pictograms: [...pictograms.values()].slice(0, 4),
    statements: statements.slice(0, 6),
  };
}

export async function fetchGhs(
  cid: number,
  signal?: AbortSignal,
  transport: PubchemTransport = DEFAULT_PUBCHEM_TRANSPORT,
): Promise<GhsInfo | null> {
  try {
    const response = await fetch(ghsUrl(cid, transport), { signal });
    if (!response.ok) return null;
    return parseGhs(await response.json());
  } catch {
    return null;
  }
}

const SIGNAL_RU: Record<string, string> = {
  Warning: 'Внимание',
  Danger: 'Опасно',
};

const HAZARD_RU: Record<string, string> = {
  H225: 'легковоспламеняющаяся жидкость',
  H226: 'горючая жидкость',
  H228: 'горючее твёрдое вещество',
  H272: 'может усилить возгорание',
  H290: 'может вызывать коррозию металлов',
  H302: 'вредно при проглатывании',
  H304: 'может быть смертельно при проглатывании',
  H311: 'токсично при контакте с кожей',
  H314: 'вызывает тяжёлые ожоги кожи',
  H315: 'раздражение кожи',
  H318: 'серьёзное повреждение глаз',
  H319: 'раздражение глаз',
  H330: 'смертельно при вдыхании',
  H332: 'вредно при вдыхании',
  H334: 'может вызывать аллергию при вдыхании',
  H335: 'раздражение дыхательных путей',
  H340: 'может вызывать генетические дефекты',
  H350: 'может вызывать рак',
  H360: 'может вредить репродуктивной функции',
  H370: 'поражает органы',
  H372: 'поражает органы при длительном воздействии',
  H410: 'опасно для водных организмов',
  H411: 'токсично для водных организмов',
};

export function hazardCode(statement: string): string | null {
  const match = /^(H\d{3})/.exec(statement.trim());
  return match ? match[1] : null;
}

/** Короткая русская подпись: «Внимание: вредно при проглатывании». */
export function ghsSummary(info: GhsInfo): string | null {
  const signalRu = info.signal ? (SIGNAL_RU[info.signal] ?? info.signal) : null;
  const first = info.statements[0];
  const code = first ? hazardCode(first) : null;

  let phrase: string | null = null;
  if (code && HAZARD_RU[code]) {
    phrase = HAZARD_RU[code];
  } else if (first) {
    phrase = first
      .replace(/^H\d{3}\s*(\([^)]*\))?:\s*/, '')
      .replace(/\s*\[.*$/, '')
      .toLowerCase();
  }

  const parts = [signalRu, phrase].filter((part): part is string => Boolean(part));
  return parts.length > 0 ? parts.join(': ') : null;
}
