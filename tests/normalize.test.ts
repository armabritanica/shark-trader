import { describe, expect, it } from 'vitest';
import { normalizeTradeDetail, parseTradeList } from '../src/core/normalize';
import { buildEvaluatedTrade, NO_VALUES } from '../src/core/enrich';
import { DEMO_ME, DEMO_TRADES, DEMO_VALUES } from '../src/demo/data';

describe('lista de trades', () => {
  it('lê a página e remove trades duplicadas', () => {
    const page = parseTradeList({
      previousPageCursor: null,
      nextPageCursor: 'abc',
      data: [
        { id: 1, user: { id: 9, name: 'a', displayName: 'A' }, created: '2026-01-01T00:00:00Z', isActive: true, status: 'Open' },
        { id: 1, user: { id: 9, name: 'a', displayName: 'A' }, created: '2026-01-01T00:00:00Z', isActive: true, status: 'Open' },
        { id: 2, user: { id: 8, name: 'b' }, status: 'Completed' },
        { id: 'lixo' },
      ],
    });
    expect(page.items.map((t) => t.id)).toEqual([1, 2]);
    expect(page.items[1]!.partner.displayName).toBe('b');
    expect(page.nextCursor).toBe('abc');
  });

  it('rejeita formato inesperado', () => {
    expect(() => parseTradeList({})).toThrow();
  });
});

describe('detalhes v2/v1 e perspectiva', () => {
  it('v2 com o usuário como participante A', () => {
    const d = DEMO_TRADES.inbound[0]!;
    const t = normalizeTradeDetail(d.detail, DEMO_ME.id, d.summary);
    expect(t.perspectiveCertain).toBe(true);
    expect(t.give.items).toHaveLength(2);
    expect(t.receive.items).toHaveLength(1);
    expect(t.partner.name).toBe('tubarao_azul');
    expect(t.give.items[0]!.assetId).toBe(900002);
    expect(t.give.items[0]!.serial).toBe(179381);
  });

  it('v2 com o usuário como participante B inverte os lados', () => {
    const d = DEMO_TRADES.inbound[2]!;
    const t = normalizeTradeDetail(d.detail, DEMO_ME.id, d.summary);
    expect(t.give.items[0]!.serial).toBe(91);
    expect(t.receive.items[0]!.serial).toBe(44);
    expect(t.partner.name).toBe('baleia_feliz');
  });

  it('v1 (offers/userAssets) com Robux', () => {
    const d = DEMO_TRADES.inbound[1]!;
    const t = normalizeTradeDetail(d.detail, DEMO_ME.id, d.summary);
    expect(t.give.items[0]!.instanceId).toBe('ua:7001');
    expect(t.receive.robux).toBe(10000);
    expect(t.receive.items).toHaveLength(2);
  });

  it('sem saber o usuário: assume offers[0] e sinaliza incerteza', () => {
    const d = DEMO_TRADES.inbound[1]!;
    const t = normalizeTradeDetail(d.detail, null, d.summary);
    expect(t.perspectiveCertain).toBe(false);
    expect(t.give.items[0]!.instanceId).toBe('ua:7001');
  });

  it('itens sem instanceId recebem IDs distintos (não são deduplicados por engano)', () => {
    const raw = {
      participantAOffer: { user: DEMO_ME, robux: 0, items: [{ itemTarget: { targetId: '5' }, recentAveragePrice: 10 }, { itemTarget: { targetId: '5' }, recentAveragePrice: 10 }] },
      participantBOffer: { user: { id: 2, name: 'b' }, robux: 0, items: [] },
    };
    const t = normalizeTradeDetail(raw, DEMO_ME.id);
    const ev = buildEvaluatedTrade(t, NO_VALUES, new Map(), { compareBy: 'rap', partnerAvatar: null, source: 'live' });
    expect(ev.evaluation.give.rap).toBe(20);
  });

  it('todas as trades de demonstração são avaliadas sem erro', () => {
    const lookup = { providerLabel: 'Demo', updatedAt: 0, get: (id: number) => DEMO_VALUES.get(id), itemUrl: () => null };
    const outcomes = Object.values(DEMO_TRADES)
      .flat()
      .map((d) => buildEvaluatedTrade(normalizeTradeDetail(d.detail, DEMO_ME.id, d.summary), lookup, new Map(), { compareBy: 'value', partnerAvatar: null, source: 'demo' }).evaluation);
    expect(outcomes.map((o) => o.outcome)).toEqual(['win', 'loss', 'even', 'win', 'win', 'loss', 'win']);
    expect(outcomes[4]!.incomplete).toBe(true);
    expect(outcomes[1]!.usesRapEstimate).toBe(true);
  });
});
