import { assetIdsOf, buildEvaluatedTrade } from '../core/enrich';
import { HttpError } from '../core/http';
import { normalizeTradeDetail } from '../core/normalize';
import { getProvider } from '../providers/registry';
import type { RobloxClient } from '../roblox/client';
import type { Settings } from '../shared/settings';
import type { EvaluatedTrade, RobloxUser, TradeListPage, TradeSummary, TradeTab } from '../shared/types';
import type { ValuesStore } from './values';

interface CacheEntry<T> {
  at: number;
  value: T;
}

class TtlCache<K, V> {
  private m = new Map<K, CacheEntry<V>>();
  constructor(private readonly cap: number, private readonly now: () => number) {}
  get(k: K, ttl: number): V | undefined {
    const e = this.m.get(k);
    if (!e) return undefined;
    if (this.now() - e.at > ttl) {
      this.m.delete(k);
      return undefined;
    }
    return e.value;
  }
  set(k: K, v: V): void {
    this.m.delete(k);
    this.m.set(k, { at: this.now(), value: v });
    while (this.m.size > this.cap) this.m.delete(this.m.keys().next().value as K);
  }
}

export interface ListWithAvatars extends TradeListPage {
  avatars: Record<number, string>;
}

/** Orquestra cliente Roblox + values + caches para atender a UI e as notificações. */
export class TradeService {
  private me: CacheEntry<RobloxUser> | null = null;
  private details: TtlCache<number, unknown>;
  private summaries: TtlCache<number, TradeSummary>;
  private thumbs: TtlCache<number, string>;
  private avatars: TtlCache<number, string>;

  constructor(
    private readonly client: RobloxClient,
    private readonly values: ValuesStore,
    private readonly getSettings: () => Promise<Settings>,
    private readonly now: () => number = Date.now,
  ) {
    this.details = new TtlCache(300, now);
    this.summaries = new TtlCache(1000, now);
    this.thumbs = new TtlCache(3000, now);
    this.avatars = new TtlCache(1000, now);
  }

  async getMe(force = false): Promise<RobloxUser> {
    if (!force && this.me && this.now() - this.me.at < 10 * 60_000) return this.me.value;
    try {
      const u = await this.client.getAuthenticatedUser();
      this.me = { at: this.now(), value: u };
      return u;
    } catch (e) {
      if (e instanceof HttpError && e.kind === 'unauthorized') this.me = null;
      throw e;
    }
  }

  async listTrades(tab: TradeTab, cursor: string | null, limit: 10 | 25 = 25): Promise<ListWithAvatars> {
    const page = await this.client.listTrades(tab, cursor, limit);
    for (const s of page.items) this.summaries.set(s.id, s);
    const avatars = await this.getAvatars(page.items.map((s) => s.partner.id)).catch(() => ({}));
    return { ...page, avatars };
  }

  async getAvatars(userIds: number[]): Promise<Record<number, string>> {
    const DAY = 24 * 3600_000;
    const out: Record<number, string> = {};
    const missing: number[] = [];
    for (const id of new Set(userIds)) {
      const c = this.avatars.get(id, DAY);
      if (c) out[id] = c;
      else missing.push(id);
    }
    if (missing.length) {
      const got = await this.client.getUserHeadshots(missing);
      for (const [id, url] of got) {
        this.avatars.set(id, url);
        out[id] = url;
      }
    }
    return out;
  }

  private async getThumbs(assetIds: number[]): Promise<Map<number, string>> {
    const DAY = 24 * 3600_000;
    const out = new Map<number, string>();
    const missing: number[] = [];
    for (const id of assetIds) {
      const c = this.thumbs.get(id, DAY);
      if (c) out.set(id, c);
      else missing.push(id);
    }
    if (missing.length) {
      try {
        const got = await this.client.getAssetThumbnails(missing);
        for (const [id, url] of got) {
          this.thumbs.set(id, url);
          out.set(id, url);
        }
      } catch {
        // Imagens são opcionais: a UI mostra um marcador no lugar.
      }
    }
    return out;
  }

  async getTrade(id: number, tab: TradeTab | null): Promise<EvaluatedTrade> {
    const settings = await this.getSettings();
    const provider = getProvider(settings.valueProvider);
    // Trades encerradas/completadas não mudam: cache longo. Abertas: cache curto.
    const ttl = tab === 'completed' || tab === 'inactive' ? 6 * 3600_000 : 60_000;
    let raw = this.details.get(id, ttl);
    if (raw === undefined) {
      raw = await this.client.getTradeDetailRaw(id);
      this.details.set(id, raw);
    }
    const me = await this.getMe().catch(() => null);
    const summary = this.summaries.get(id, 24 * 3600_000) ?? null;
    const trade = normalizeTradeDetail(raw, me?.id ?? null, summary);

    await this.values.ensureLoaded(provider);
    if (provider && this.values.isStale(provider)) {
      // Não bloqueia a UI por muito tempo se o provedor estiver lento/fora do ar.
      await Promise.race([this.values.refresh(provider).catch(() => undefined), sleep(4000)]);
    }
    const thumbs = await this.getThumbs(assetIdsOf(trade));
    const avatars = await this.getAvatars([trade.partner.id]).catch(() => ({}) as Record<number, string>);
    return buildEvaluatedTrade(trade, this.values.lookup(provider), thumbs, {
      compareBy: settings.tradePage.compareBy,
      partnerAvatar: avatars[trade.partner.id] ?? null,
      source: 'live',
    });
  }
}

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
