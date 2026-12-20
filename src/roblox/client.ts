import { Cooldown, fetchJson, HttpError, RateLimiter, type FetchFn, type RetryOptions, DEFAULT_RETRY } from '../core/http';
import { parseTradeList, parseUser } from '../core/normalize';
import { TAB_API_NAME, type RobloxUser, type TradeListPage, type TradeTab } from '../shared/types';

/**
 * Cliente SOMENTE LEITURA das APIs web do Roblox.
 * - Não lê nem manipula cookies: o navegador anexa a sessão do usuário (credentials: 'include')
 *   porque a extensão tem permissão de host para estes domínios.
 * - Não implementa aceitar/enviar/recusar/contra-propor trades.
 * - Todas as chamadas passam por uma fila com intervalo mínimo e um disjuntor para 429.
 */
export class RobloxClient {
  private readonly limiters = new Map<string, RateLimiter>();
  readonly cooldown: Cooldown;

  constructor(
    private readonly fetchFn: FetchFn,
    private readonly opts: { minIntervalMs?: number; retry?: RetryOptions; now?: () => number; cooldownMs?: number } = {},
  ) {
    this.cooldown = new Cooldown(opts.now);
  }

  private limiter(host: string): RateLimiter {
    let l = this.limiters.get(host);
    if (!l) {
      l = new RateLimiter(this.opts.minIntervalMs ?? 400, this.opts.now);
      this.limiters.set(host, l);
    }
    return l;
  }

  private async get<T>(url: string): Promise<T> {
    this.cooldown.check();
    const host = new URL(url).host;
    try {
      return await this.limiter(host).schedule(() =>
        fetchJson<T>(this.fetchFn, url, { credentials: 'include', headers: { Accept: 'application/json' } }, this.opts.retry ?? DEFAULT_RETRY),
      );
    } catch (e) {
      if (e instanceof HttpError && e.kind === 'rate_limited') {
        this.cooldown.trip(Math.max(e.retryAfterMs ?? 0, this.opts.cooldownMs ?? 120_000));
      }
      throw e;
    }
  }

  async getAuthenticatedUser(): Promise<RobloxUser> {
    const raw = await this.get('https://users.roblox.com/v1/users/authenticated');
    const u = parseUser(raw);
    if (!u) throw new HttpError('bad_response', 'unexpected user shape');
    return u;
  }

  async listTrades(tab: TradeTab, cursor: string | null = null, limit: 10 | 25 | 50 | 100 = 25): Promise<TradeListPage> {
    const q = new URLSearchParams({ limit: String(limit), sortOrder: 'Desc' });
    if (cursor) q.set('cursor', cursor);
    const raw = await this.get(`https://trades.roblox.com/v1/trades/${TAB_API_NAME[tab]}?${q}`);
    return parseTradeList(raw);
  }

  /** Detalhes: tenta o endpoint recomendado (v2) e cai para o legado (v1) se ele não responder. */
  async getTradeDetailRaw(tradeId: number): Promise<unknown> {
    try {
      return await this.get(`https://trades.roblox.com/v2/trades/${tradeId}`);
    } catch (e) {
      if (e instanceof HttpError && (e.kind === 'not_found' || e.kind === 'bad_response' || e.kind === 'server')) {
        return this.get(`https://trades.roblox.com/v1/trades/${tradeId}`);
      }
      throw e;
    }
  }

  async getAssetThumbnails(assetIds: number[]): Promise<Map<number, string>> {
    return this.thumbs('assets', 'assetIds', assetIds, '110x110');
  }

  async getUserHeadshots(userIds: number[]): Promise<Map<number, string>> {
    return this.thumbs('users/avatar-headshot', 'userIds', userIds, '150x150');
  }

  private async thumbs(path: string, param: string, ids: number[], size: string): Promise<Map<number, string>> {
    const out = new Map<number, string>();
    const unique = [...new Set(ids)].filter((x) => Number.isSafeInteger(x) && x > 0);
    for (let i = 0; i < unique.length; i += 100) {
      const chunk = unique.slice(i, i + 100);
      const q = new URLSearchParams({ [param]: chunk.join(','), size, format: 'Png', isCircular: 'false' });
      if (path === 'assets') q.set('returnPolicy', 'PlaceHolder');
      const raw = await this.get<{ data?: unknown }>(`https://thumbnails.roblox.com/v1/${path}?${q}`);
      if (Array.isArray(raw?.data)) {
        for (const row of raw.data as Array<Record<string, unknown>>) {
          const id = Number(row.targetId);
          const url = row.imageUrl;
          if (Number.isSafeInteger(id) && typeof url === 'string' && isSafeImageUrl(url)) out.set(id, url);
        }
      }
    }
    return out;
  }
}

/** Só aceitamos imagens https do CDN do Roblox (evita injetar URLs arbitrárias na UI). */
export function isSafeImageUrl(url: string): boolean {
  try {
    const u = new URL(url);
    return u.protocol === 'https:' && (u.hostname.endsWith('.rbxcdn.com') || u.hostname === 'rbxcdn.com');
  } catch {
    return false;
  }
}
