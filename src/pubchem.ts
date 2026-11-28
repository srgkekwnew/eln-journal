/** Формат CAS RN: 2–7 цифр, дефис, 2 цифры, дефис, контрольная цифра. */
export const CAS_PATTERN = /^\d{2,7}-\d{2}-\d$/;

export interface PubChemCompound {
  cid: number;
  formula: string;
  molarMass: number;
}

export type PubChemResult =
  | { status: 'ok'; compound: PubChemCompound }
  | { status: 'not-found'; message: string }
  | { status: 'error'; message: string };

interface PugPropertyResponse {
  PropertyTable?: {
    Properties?: Array<{
      CID?: number;
      MolecularFormula?: string;
      MolecularWeight?: string | number;
    }>;
  };
}

export function isValidCas(value: string): boolean {
  return CAS_PATTERN.test(value.trim());
}

/** Прокси Vite переписывает /pubchem → /rest/pug на стороне dev/preview-сервера. */
export function propertiesUrl(cas: string): string {
  return `/pubchem/compound/name/${encodeURIComponent(cas.trim())}/property/MolecularFormula,MolecularWeight/JSON`;
}

export function structureUrl(cid: number, size = 300): string {
  return `/pubchem/compound/cid/${cid}/PNG?record_type=2d&image_size=${size}x${size}`;
}

/** Страница соединения на pubchem.ncbi.nlm.nih.gov (для ссылки «Открыть в PubChem»). */
export function compoundUrl(cid: number): string {
  return `https://pubchem.ncbi.nlm.nih.gov/compound/${cid}`;
}

/**
 * Ищет соединение по CAS RN. Ошибки сети не бросает — возвращает статус,
 * чтобы интерфейс мог показать сообщение и оставить ручной ввод.
 */
export async function lookupCompoundByCas(cas: string, signal?: AbortSignal): Promise<PubChemResult> {
  if (!isValidCas(cas)) {
    return { status: 'not-found', message: 'Проверьте формат CAS: например, 50-78-2' };
  }

  try {
    const response = await fetch(propertiesUrl(cas), { signal });

    if (response.status === 404) {
      return { status: 'not-found', message: 'Вещество с таким CAS не найдено в PubChem' };
    }
    if (!response.ok) {
      return { status: 'error', message: 'PubChem вернул ошибку — заполните данные вручную' };
    }

    const data = (await response.json()) as PugPropertyResponse;
    const properties = data.PropertyTable?.Properties?.[0];

    if (!properties || typeof properties.CID !== 'number') {
      return { status: 'not-found', message: 'Вещество с таким CAS не найдено в PubChem' };
    }

    const molarMass = Number(properties.MolecularWeight);
    if (!Number.isFinite(molarMass) || molarMass <= 0) {
      return { status: 'error', message: 'PubChem не вернул молярную массу' };
    }

    return {
      status: 'ok',
      compound: {
        cid: properties.CID,
        formula: properties.MolecularFormula ?? '',
        molarMass,
      },
    };
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') {
      return { status: 'error', message: 'PubChem не ответил вовремя — заполните данные вручную' };
    }
    return { status: 'error', message: 'PubChem недоступен — заполните данные вручную' };
  }
}
