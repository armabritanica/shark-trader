import { cleanNumber } from './calc';
import { HttpError } from './http';
import type { NormalizedTrade, RobloxUser, TradeItem, TradeListPage, TradeOffer, TradeSummary } from '../shared/types';

type Obj = Record<string, unknown>;
const isObj = (x: unknown): x is Obj => !!x && typeof x === 'object' && !Array.isArray(x);
const str = (x: unknown): string | null => (typeof x === 'string' ? x : null);
const num = (x: unknown): number | null => {
  if (typeof x === 'number' && Number.isFinite(x)) return x;
  if (typeof x === 'string' && /^\d+$/.test(x)) return Number(x);
  return null;
};

export function parseUser(x: unknown): RobloxUser | null {
  if (!isObj(x)) return null;
  const id = num(x.id);
  if (id === null) return null;
  const name = str(x.name) ?? String(id);
  return { id, name, displayName: str(x.displayName) ?? name };
}

/** Resposta de GET trades.roblox.com/v1/trades/{status}. */
export function parseTradeList(raw: unknown): TradeListPage {
  if (!isObj(raw) || !Array.isArray(raw.data)) throw new HttpError('bad_response', 'unexpected trade list shape');
  const items: TradeSummary[] = [];
  const seen = new Set<number>();
  for (const row of raw.data) {
    if (!isObj(row)) continue;
    const id = num(row.id);
    const partner = parseUser(row.user);
    if (id === null || !partner || seen.has(id)) continue;
    seen.add(id);
    items.push({
      id,
      partner,
      created: str(row.created),
      expiration: str(row.expiration),
      isActive: row.isActive === true,
      status: str(row.status) ?? 'Unknown',
    });
  }
  return { items, nextCursor: str(raw.nextPageCursor) };
}

/** Item no formato v2 (TradableItemInstance). */
function parseV2Item(x: unknown, idx: number): TradeItem | null {
  if (!isObj(x)) return null;
  const target = isObj(x.itemTarget) ? x.itemTarget : {};
  const assetId = num(target.targetId);
  const serial = num(x.serialNumber);
  const instanceId = str(x.collectibleItemInstanceId) ?? `v2:${assetId ?? 'x'}:${serial ?? 'x'}:${idx}`;
  return {
    instanceId,
    assetId,
    name: str(x.itemName) ?? (assetId ? `#${assetId}` : '?'),
    serial,
    rap: cleanNumber(num(x.recentAveragePrice)),
    originalPrice: cleanNumber(num(x.originalPrice)),
    stock: cleanNumber(num(x.assetStock)),
    onHold: x.isOnHold === true,
  };
}

/** Item no formato v1 (UserAssetResponse). */
function parseV1Item(x: unknown, idx: number): TradeItem | null {
  if (!isObj(x)) return null;
  const assetId = num(x.assetId);
  const uaid = num(x.id);
  const serial = num(x.serialNumber);
  return {
    instanceId: uaid !== null ? `ua:${uaid}` : `v1:${assetId ?? 'x'}:${serial ?? 'x'}:${idx}`,
    assetId,
    name: str(x.name) ?? (assetId ? `#${assetId}` : '?'),
    serial,
    rap: cleanNumber(num(x.recentAveragePrice)),
    originalPrice: cleanNumber(num(x.originalPrice)),
    stock: cleanNumber(num(x.assetStock)),
    onHold: false,
  };
}

interface RawOffer {
  user: RobloxUser | null;
  offer: TradeOffer;
}

function parseOffer(x: unknown, kind: 'v1' | 'v2'): RawOffer {
  if (!isObj(x)) return { user: null, offer: { items: [], robux: 0 } };
  const list = kind === 'v2' ? x.items : x.userAssets;
  const parse = kind === 'v2' ? parseV2Item : parseV1Item;
  const items = Array.isArray(list) ? list.map(parse).filter((i): i is TradeItem => i !== null) : [];
  return { user: parseUser(x.user), offer: { items, robux: cleanNumber(num(x.robux)) ?? 0 } };
}

/**
 * Normaliza detalhes de trade (v2 ou v1) para a perspectiva do usuário conectado.
 * v2: participantAOffer / participantBOffer. v1: offers[] (o Roblox coloca o usuário autenticado em offers[0]).
 */
export function normalizeTradeDetail(raw: unknown, myUserId: number | null, summary?: TradeSummary | null): NormalizedTrade {
  if (!isObj(raw)) throw new HttpError('bad_response', 'unexpected trade detail shape');
  let a: RawOffer;
  let b: RawOffer;
  if ('participantAOffer' in raw || 'participantBOffer' in raw) {
    a = parseOffer(raw.participantAOffer, 'v2');
    b = parseOffer(raw.participantBOffer, 'v2');
  } else if (Array.isArray(raw.offers)) {
    a = parseOffer(raw.offers[0], 'v1');
    b = parseOffer(raw.offers[1], 'v1');
  } else {
    throw new HttpError('bad_response', 'trade detail without offers');
  }

  let mine = a;
  let theirs = b;
  let certain = false;
  if (myUserId !== null) {
    if (a.user?.id === myUserId) certain = true;
    else if (b.user?.id === myUserId) {
      mine = b;
      theirs = a;
      certain = true;
    }
  }

  const partner =
    theirs.user ?? parseUser(raw.user) ?? summary?.partner ?? { id: 0, name: '?', displayName: '?' };
  const id = num(raw.tradeId) ?? num(raw.id) ?? summary?.id ?? 0;
  return {
    id,
    status: str(raw.status) ?? summary?.status ?? 'Unknown',
    created: str(raw.created) ?? summary?.created ?? null,
    partner,
    give: mine.offer,
    receive: theirs.offer,
    perspectiveCertain: certain,
  };
}
