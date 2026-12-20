import { fetchJson, HttpError, type FetchFn } from '../core/http';
import type { DemandLevel, ThirdPartyValue, TrendLevel } from '../shared/types';
import type { ValueProvider } from './types';

export const ROLIMONS_ITEMS_URL = 'https://api.rolimons.com/items/v2/itemdetails';

const DEMAND: Record<number, DemandLevel> = { 0: 'terrible', 1: 'low', 2: 'normal', 3: 'high', 4: 'amazing' };
const TREND: Record<number, TrendLevel> = { 0: 'lowering', 1: 'unstable', 2: 'stable', 3: 'raising', 4: 'fluctuating' };

const n = (x: unknown): number | null => (typeof x === 'number' && Number.isFinite(x) ? x : null);

/**
 * Formato público do itemdetails da Rolimon's:
 * items[assetId] = [name, acronym, rap, value, default_value, demand, trend, projected, hyped, rare]
 * Convenção: -1 significa "não definido". Não inventamos nada: -1 vira null/false.
 */
export function parseRolimonsItemDetails(raw: unknown): Map<number, ThirdPartyValue> {
  if (!raw || typeof raw !== 'object') throw new HttpError('bad_response', 'rolimons: not an object');
  const r = raw as Record<string, unknown>;
  if (r.success !== true || !r.items || typeof r.items !== 'object') {
    throw new HttpError('bad_response', 'rolimons: unexpected shape');
  }
  const out = new Map<number, ThirdPartyValue>();
  for (const [key, arr] of Object.entries(r.items as Record<string, unknown>)) {
    const assetId = Number(key);
    if (!Number.isSafeInteger(assetId) || assetId <= 0 || !Array.isArray(arr)) continue;
    const [name, acronym, rap, value, , demand, trend, projected, hyped, rare] = arr as unknown[];
    const rapN = n(rap);
    const valN = n(value);
    const dem = n(demand);
    const tr = n(trend);
    out.set(assetId, {
      assetId,
      name: typeof name === 'string' ? name : `#${assetId}`,
      acronym: typeof acronym === 'string' && acronym.length > 0 ? acronym : null,
      rap: rapN !== null && rapN >= 0 ? rapN : null,
      value: valN !== null && valN >= 0 ? valN : null,
      demand: dem !== null ? (DEMAND[dem] ?? null) : null,
      trend: tr !== null ? (TREND[tr] ?? null) : null,
      projected: projected === 1,
      hyped: hyped === 1,
      rare: rare === 1,
    });
  }
  return out;
}

export const rolimonsProvider: ValueProvider = {
  id: 'rolimons',
  label: "Rolimon's",
  homepage: 'https://www.rolimons.com',
  // A Rolimon's mantém este endpoint em cache por ~60 s e limita a ~10 req/min.
  // Baixamos a base inteira no máximo a cada 10 min (o alarme roda a cada 30 min).
  minRefreshMs: 10 * 60_000,
  async fetchAll(fetchFn: FetchFn) {
    const json = await fetchJson(fetchFn, ROLIMONS_ITEMS_URL, { credentials: 'omit', cache: 'no-store' });
    return parseRolimonsItemDetails(json);
  },
  itemUrl(assetId: number) {
    return `https://www.rolimons.com/item/${assetId}`;
  },
};
