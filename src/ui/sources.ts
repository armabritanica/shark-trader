import { buildEvaluatedTrade, type ValueLookup } from '../core/enrich';
import { HttpError } from '../core/http';
import { normalizeTradeDetail } from '../core/normalize';
import { DEMO_ME, DEMO_TRADES, DEMO_VALUES } from '../demo/data';
import { sendRequest } from '../shared/messages';
import type { CompareBy, EvaluatedTrade, StatusInfo, TradeListPage, TradeTab } from '../shared/types';

export interface ListPage extends TradeListPage {
  avatars: Record<number, string>;
}

/** Fonte de dados da Visão Shark: ao vivo (via service worker) ou demonstração (local). */
export interface TradeDataSource {
  readonly mode: 'live' | 'demo';
  getStatus(): Promise<StatusInfo>;
  listTrades(tab: TradeTab, cursor: string | null): Promise<ListPage>;
  getTrade(id: number, tab: TradeTab): Promise<EvaluatedTrade>;
}

export class LiveSource implements TradeDataSource {
  readonly mode = 'live' as const;
  getStatus() {
    return sendRequest<StatusInfo>({ type: 'status:get' });
  }
  listTrades(tab: TradeTab, cursor: string | null) {
    return sendRequest<ListPage>({ type: 'trades:list', tab, cursor });
  }
  getTrade(id: number, tab: TradeTab) {
    return sendRequest<EvaluatedTrade>({ type: 'trade:get', id, tab });
  }
}

const DEMO_LOOKUP: ValueLookup = {
  providerLabel: "Demo (fictício)",
  updatedAt: Date.now(),
  get: (id) => DEMO_VALUES.get(id),
  itemUrl: () => null,
};

export class DemoSource implements TradeDataSource {
  readonly mode = 'demo' as const;
  constructor(private readonly compareBy: () => CompareBy) {}
  async getStatus(): Promise<StatusInfo> {
    return {
      auth: 'ok',
      user: DEMO_ME,
      lastPollAt: null,
      lastError: null,
      cooldownUntil: null,
      valuesProvider: DEMO_LOOKUP.providerLabel,
      valuesUpdatedAt: DEMO_LOOKUP.updatedAt,
      valuesCount: DEMO_VALUES.size,
    };
  }
  async listTrades(tab: TradeTab): Promise<ListPage> {
    await delay(150);
    return { items: DEMO_TRADES[tab].map((d) => d.summary), nextCursor: null, avatars: {} };
  }
  async getTrade(id: number, tab: TradeTab): Promise<EvaluatedTrade> {
    await delay(120);
    const d = DEMO_TRADES[tab].find((x) => x.summary.id === id) ?? Object.values(DEMO_TRADES).flat().find((x) => x.summary.id === id);
    if (!d) throw new HttpError('not_found', 'demo trade not found');
    const trade = normalizeTradeDetail(d.detail, DEMO_ME.id, d.summary);
    const ev = buildEvaluatedTrade(trade, DEMO_LOOKUP, new Map(), {
      compareBy: this.compareBy(),
      partnerAvatar: null,
      source: 'demo',
    });
    // IDs fictícios: sem links externos.
    for (const it of [...ev.trade.give.items, ...ev.trade.receive.items]) it.links = { roblox: null, thirdParty: null };
    return ev;
  }
}

const delay = (ms: number) => new Promise((r) => setTimeout(r, ms));
