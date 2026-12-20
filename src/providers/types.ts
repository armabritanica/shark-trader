import type { FetchFn } from '../core/http';
import type { ThirdPartyValue } from '../shared/types';

/**
 * Provedor de avaliações de TERCEIROS (values, demand, trend, tags).
 * Implementações são substituíveis: basta registrar outra em providers/registry.ts.
 */
export interface ValueProvider {
  readonly id: string;
  readonly label: string;
  readonly homepage: string;
  /** Intervalo mínimo entre downloads completos (respeita o cache do provedor). */
  readonly minRefreshMs: number;
  fetchAll(fetchFn: FetchFn): Promise<Map<number, ThirdPartyValue>>;
  itemUrl(assetId: number): string;
}
