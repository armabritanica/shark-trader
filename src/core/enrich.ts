import { dedupeItems, evaluateTrade } from './calc';
import type {
  CompareBy,
  EnrichedItem,
  EvaluatedTrade,
  NormalizedTrade,
  ThirdPartyValue,
  TradeItem,
} from '../shared/types';

export interface ValueLookup {
  providerLabel: string | null;
  updatedAt: number | null;
  get(assetId: number): ThirdPartyValue | undefined;
  itemUrl(assetId: number): string | null;
}

export const NO_VALUES: ValueLookup = {
  providerLabel: null,
  updatedAt: null,
  get: () => undefined,
  itemUrl: () => null,
};

/**
 * Junta dados oficiais (RAP do Roblox) com avaliações de terceiros.
 * RAP oficial sempre tem prioridade; o RAP de terceiros só é usado se o oficial faltar, e fica marcado.
 */
export function enrichItem(item: TradeItem, values: ValueLookup, thumbs: ReadonlyMap<number, string>): EnrichedItem {
  const tp = item.assetId !== null ? values.get(item.assetId) : undefined;
  const rap = item.rap ?? tp?.rap ?? null;
  return {
    ...item,
    rap,
    rapSource: item.rap !== null ? 'roblox' : tp?.rap != null ? 'thirdparty' : null,
    thumbnail: item.assetId !== null ? (thumbs.get(item.assetId) ?? null) : null,
    value: tp?.value ?? null,
    valueSource: tp?.value != null ? values.providerLabel : null,
    demand: tp?.demand ?? null,
    trend: tp?.trend ?? null,
    rare: tp?.rare ?? false,
    projected: tp?.projected ?? false,
    hyped: tp?.hyped ?? false,
    links: {
      roblox: item.assetId !== null ? `https://www.roblox.com/catalog/${item.assetId}/` : null,
      thirdParty: item.assetId !== null ? values.itemUrl(item.assetId) : null,
    },
  };
}

export function buildEvaluatedTrade(
  trade: NormalizedTrade,
  values: ValueLookup,
  thumbs: ReadonlyMap<number, string>,
  opts: { compareBy: CompareBy; partnerAvatar: string | null; source: 'live' | 'demo' },
): EvaluatedTrade {
  const give = dedupeItems(trade.give.items).map((i) => enrichItem(i, values, thumbs));
  const receive = dedupeItems(trade.receive.items).map((i) => enrichItem(i, values, thumbs));
  const enriched: NormalizedTrade<EnrichedItem> = {
    ...trade,
    give: { items: give, robux: trade.give.robux },
    receive: { items: receive, robux: trade.receive.robux },
  };
  return {
    trade: enriched,
    evaluation: evaluateTrade(enriched.give, enriched.receive, opts.compareBy),
    partnerAvatar: opts.partnerAvatar,
    values: { provider: values.providerLabel, updatedAt: values.updatedAt },
    source: opts.source,
  };
}

export function assetIdsOf(trade: NormalizedTrade): number[] {
  const ids = [...trade.give.items, ...trade.receive.items]
    .map((i) => i.assetId)
    .filter((x): x is number => x !== null);
  return [...new Set(ids)];
}
