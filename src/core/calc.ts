import type { CompareBy, Diff, Outcome, SideTotals, TradeEvaluation } from '../shared/types';

/** Taxa do Roblox sobre Robux recebidos em trades (o destinatário recebe 70%). */
export const ROBUX_TRADE_FEE = 0.3;

export interface ValuedItem {
  instanceId: string;
  rap: number | null;
  value: number | null;
}

/** Número válido (finito, >= 0) ou null. Nunca transforma "ausente" em 0. */
export function cleanNumber(x: unknown): number | null {
  return typeof x === 'number' && Number.isFinite(x) && x >= 0 ? x : null;
}

/**
 * Remove repetições da MESMA cópia (mesmo instanceId), que podem vir de respostas
 * duplicadas. Duas cópias diferentes do mesmo asset são mantidas (ambas contam).
 */
export function dedupeItems<T extends { instanceId: string }>(items: readonly T[]): T[] {
  const seen = new Set<string>();
  const out: T[] = [];
  for (const it of items) {
    if (it.instanceId && seen.has(it.instanceId)) continue;
    if (it.instanceId) seen.add(it.instanceId);
    out.push(it);
  }
  return out;
}

export function robuxCounted(robux: number, side: 'give' | 'receive'): number {
  const r = cleanNumber(robux) ?? 0;
  return side === 'receive' ? Math.floor(r * (1 - ROBUX_TRADE_FEE)) : r;
}

export function sumSide(items: readonly ValuedItem[], robux: number, side: 'give' | 'receive'): SideTotals {
  const list = dedupeItems(items);
  let rap = 0;
  let rapMissing = 0;
  let value = 0;
  let valueMissing = 0;
  let estimate = 0;
  for (const it of list) {
    const r = cleanNumber(it.rap);
    const v = cleanNumber(it.value);
    if (r === null) rapMissing++;
    else rap += r;
    if (v === null) valueMissing++;
    else value += v;
    estimate += v ?? r ?? 0;
  }
  const gross = cleanNumber(robux) ?? 0;
  return {
    itemCount: list.length,
    rap,
    rapMissing,
    value,
    valueMissing,
    estimate,
    robux: gross,
    robuxCounted: robuxCounted(gross, side),
  };
}

/** Diferença pela perspectiva do usuário: recebido - entregue. */
export function diff(give: number, receive: number): Diff {
  const abs = receive - give;
  let pct: number | null;
  if (give === 0) pct = receive === 0 ? 0 : null;
  else pct = (abs / give) * 100;
  return { abs, pct };
}

export function outcomeOf(d: Diff, hasData: boolean): Outcome {
  if (!hasData) return 'unknown';
  if (d.abs > 0) return 'win';
  if (d.abs < 0) return 'loss';
  return 'even';
}

export function evaluateTrade(
  give: { items: readonly ValuedItem[]; robux: number },
  receive: { items: readonly ValuedItem[]; robux: number },
  compareBy: CompareBy = 'value',
): TradeEvaluation {
  const g = sumSide(give.items, give.robux, 'give');
  const r = sumSide(receive.items, receive.robux, 'receive');
  const rapDiff = diff(g.rap + g.robuxCounted, r.rap + r.robuxCounted);
  const valueDiff = diff(g.value + g.robuxCounted, r.value + r.robuxCounted);
  const estimateDiff = diff(g.estimate + g.robuxCounted, r.estimate + r.robuxCounted);

  const all = [...dedupeItems(give.items), ...dedupeItems(receive.items)];
  const incomplete = all.some((i) => cleanNumber(i.rap) === null && cleanNumber(i.value) === null);
  const usesRapEstimate = all.some((i) => cleanNumber(i.value) === null && cleanNumber(i.rap) !== null);
  const anyData =
    g.robux + r.robux > 0 ||
    all.some((i) => cleanNumber(i.rap) !== null || cleanNumber(i.value) !== null);

  const main = compareBy === 'rap' ? rapDiff : estimateDiff;
  return {
    give: g,
    receive: r,
    rapDiff,
    valueDiff,
    estimateDiff,
    compareBy,
    outcome: outcomeOf(main, anyData),
    incomplete,
    usesRapEstimate,
  };
}

/** Total exibido de um lado conforme o critério (inclui Robux contabilizados). */
export function sideTotal(t: SideTotals, by: CompareBy): number {
  return (by === 'rap' ? t.rap : t.estimate) + t.robuxCounted;
}
