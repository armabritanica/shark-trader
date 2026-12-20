import { detectNewTrades, type SeenState } from '../core/dedupe';
import type { Settings } from '../shared/settings';
import type { RobloxUser, TradeListPage, TradeSummary, TradeTab } from '../shared/types';

export interface PollDeps {
  settings: Settings;
  getMe(): Promise<RobloxUser>;
  listTrades(tab: TradeTab): Promise<TradeListPage>;
  loadSeen(): Promise<SeenState>;
  saveSeen(s: SeenState): Promise<void>;
  notify(tab: TradeTab, trades: TradeSummary[]): Promise<void>;
}

export interface PollResult {
  notified: number;
  seeded: TradeTab[];
  skipped: boolean;
}

const POLLABLE: Array<{ tab: TradeTab; key: 'inbound' | 'outbound' | 'completed' }> = [
  { tab: 'inbound', key: 'inbound' },
  { tab: 'outbound', key: 'outbound' },
  { tab: 'completed', key: 'completed' },
];

/**
 * Uma rodada de verificação. Regras:
 * - Abas desativadas são "esquecidas" para que, ao reativar, não disparem trades antigas.
 * - Na primeira leitura de uma aba só memoriza IDs (sem notificar o histórico).
 * - O estado é salvo ANTES de notificar: uma falha no meio não gera repetição na próxima rodada.
 */
export async function runPoll(deps: PollDeps): Promise<PollResult> {
  const n = deps.settings.notifications;
  let seen = await deps.loadSeen();

  for (const { tab, key } of POLLABLE) {
    if (!n.enabled || !n[key]) {
      if (seen.initialized[tab] || seen.ids[tab]) {
        const initialized = { ...seen.initialized };
        const ids = { ...seen.ids };
        delete initialized[tab];
        delete ids[tab];
        seen = { ...seen, initialized, ids };
      }
    }
  }

  if (!n.enabled) {
    await deps.saveSeen(seen);
    return { notified: 0, seeded: [], skipped: true };
  }

  const me = await deps.getMe();
  const result: PollResult = { notified: 0, seeded: [], skipped: false };

  for (const { tab, key } of POLLABLE) {
    if (!n[key]) continue;
    const page = await deps.listTrades(tab);
    const det = detectNewTrades(seen, tab, page.items.map((t) => t.id), me.id);
    seen = det.state;
    await deps.saveSeen(seen);
    if (det.seeded) {
      result.seeded.push(tab);
      continue;
    }
    if (det.newIds.length) {
      const set = new Set(det.newIds);
      const fresh = page.items.filter((t) => set.has(t.id));
      await deps.notify(tab, fresh);
      result.notified += fresh.length;
    }
  }
  return result;
}
