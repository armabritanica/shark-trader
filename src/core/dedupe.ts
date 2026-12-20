import type { TradeTab } from '../shared/types';

/** Estado persistido das trades já vistas, por aba. */
export interface SeenState {
  /** userId do dono do estado; trocar de conta reinicia a semeadura. */
  userId: number | null;
  initialized: Partial<Record<TradeTab, boolean>>;
  ids: Partial<Record<TradeTab, number[]>>;
}

export const SEEN_CAP = 300;

export function emptySeen(userId: number | null = null): SeenState {
  return { userId, initialized: {}, ids: {} };
}

export interface DetectResult {
  newIds: number[];
  state: SeenState;
  seeded: boolean;
}

/**
 * Compara os IDs atuais com os já vistos.
 * - Primeira vez numa aba (ou após trocar de conta): apenas memoriza, não notifica nada antigo.
 * - Depois: devolve só IDs inéditos, sem repetição, e os marca como vistos.
 */
export function detectNewTrades(
  prev: SeenState,
  tab: TradeTab,
  currentIds: readonly number[],
  userId: number | null,
  cap = SEEN_CAP,
): DetectResult {
  const base = prev.userId !== userId ? emptySeen(userId) : prev;
  const unique = [...new Set(currentIds)];
  const known = new Set(base.ids[tab] ?? []);
  const seeded = !base.initialized[tab];
  const newIds = seeded ? [] : unique.filter((id) => !known.has(id));
  const merged = [...new Set([...unique, ...(base.ids[tab] ?? [])])].slice(0, cap);
  return {
    newIds,
    seeded,
    state: {
      userId,
      initialized: { ...base.initialized, [tab]: true },
      ids: { ...base.ids, [tab]: merged },
    },
  };
}

export function notificationId(tab: TradeTab, tradeId: number): string {
  return `st|${tab}|${tradeId}`;
}

export function parseNotificationId(id: string): { tab: TradeTab; tradeId: number } | null {
  const m = /^st\|(inbound|outbound|completed|inactive)\|(\d{1,20})$/.exec(id);
  if (!m) return null;
  const tradeId = Number(m[2]);
  if (!Number.isSafeInteger(tradeId) || tradeId <= 0) return null;
  return { tab: m[1] as TradeTab, tradeId };
}
