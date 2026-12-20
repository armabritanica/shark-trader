import { describe, expect, it } from 'vitest';
import { detectNewTrades, emptySeen, notificationId, parseNotificationId, type SeenState } from '../src/core/dedupe';
import { runPoll } from '../src/background/poller';
import { buildNotificationContent } from '../src/core/notifyText';
import { evaluateTrade } from '../src/core/calc';
import { DEFAULT_SETTINGS, setPath, type Settings } from '../src/shared/settings';
import type { TradeSummary, TradeTab } from '../src/shared/types';

const summary = (id: number): TradeSummary => ({
  id,
  partner: { id: 100 + id, name: `user${id}`, displayName: `User ${id}` },
  created: null,
  expiration: null,
  isActive: true,
  status: 'Open',
});

describe('deduplicação de trades vistas', () => {
  it('primeira leitura apenas semeia (não notifica histórico)', () => {
    const r = detectNewTrades(emptySeen(), 'inbound', [3, 2, 1], 1);
    expect(r.seeded).toBe(true);
    expect(r.newIds).toEqual([]);
  });

  it('detecta só IDs inéditos, uma única vez', () => {
    let s = detectNewTrades(emptySeen(), 'inbound', [2, 1], 1).state;
    const r1 = detectNewTrades(s, 'inbound', [3, 2, 1], 1);
    expect(r1.newIds).toEqual([3]);
    s = r1.state;
    const r2 = detectNewTrades(s, 'inbound', [3, 2, 1], 1);
    expect(r2.newIds).toEqual([]);
  });

  it('IDs repetidos na mesma resposta contam uma vez', () => {
    const s = detectNewTrades(emptySeen(), 'inbound', [1], 1).state;
    expect(detectNewTrades(s, 'inbound', [5, 5, 5], 1).newIds).toEqual([5]);
  });

  it('abas independentes', () => {
    const s = detectNewTrades(emptySeen(), 'inbound', [1], 1).state;
    const r = detectNewTrades(s, 'completed', [1], 1);
    expect(r.seeded).toBe(true);
  });

  it('trocar de conta reinicia a semeadura', () => {
    const s = detectNewTrades(emptySeen(), 'inbound', [1], 1).state;
    const r = detectNewTrades(s, 'inbound', [9, 1], 2);
    expect(r.seeded).toBe(true);
    expect(r.newIds).toEqual([]);
  });

  it('limita o histórico guardado', () => {
    const s = detectNewTrades(emptySeen(), 'inbound', Array.from({ length: 50 }, (_, i) => i + 1), 1, 10).state;
    expect(s.ids.inbound).toHaveLength(10);
  });

  it('IDs de notificação são reversíveis e validados', () => {
    expect(parseNotificationId(notificationId('completed', 42))).toEqual({ tab: 'completed', tradeId: 42 });
    expect(parseNotificationId('st|inbound|abc')).toBeNull();
    expect(parseNotificationId('st|evil|1')).toBeNull();
    expect(parseNotificationId('st|more|123')).toBeNull();
  });
});

function harness(settings: Settings, pages: Record<string, number[]>) {
  let seen: SeenState = emptySeen();
  const notified: Array<{ tab: TradeTab; ids: number[] }> = [];
  const deps = {
    settings,
    getMe: async () => ({ id: 1, name: 'me', displayName: 'Me' }),
    listTrades: async (tab: TradeTab) => ({ items: (pages[tab] ?? []).map(summary), nextCursor: null }),
    loadSeen: async () => seen,
    saveSeen: async (s: SeenState) => {
      seen = s;
    },
    notify: async (tab: TradeTab, trades: TradeSummary[]) => {
      notified.push({ tab, ids: trades.map((t) => t.id) });
    },
  };
  return { deps, notified, pages, getSeen: () => seen };
}

describe('poller', () => {
  it('inicializa sem notificar e depois notifica só as novas, sem duplicar', async () => {
    const h = harness(DEFAULT_SETTINGS, { inbound: [2, 1], completed: [7] });
    const first = await runPoll(h.deps);
    expect(first.notified).toBe(0);
    expect(first.seeded).toEqual(['inbound', 'completed']);

    h.pages.inbound = [3, 2, 1];
    await runPoll(h.deps);
    expect(h.notified).toEqual([{ tab: 'inbound', ids: [3] }]);

    await runPoll(h.deps);
    expect(h.notified).toHaveLength(1);
  });

  it('respeita abas desativadas e não dispara o histórico ao reativar', async () => {
    let s = setPath(DEFAULT_SETTINGS, 'notifications.outbound', true);
    const h = harness(s, { inbound: [1], outbound: [10] });
    await runPoll(h.deps);
    s = setPath(s, 'notifications.outbound', false);
    h.deps.settings = s;
    h.pages.outbound = [11, 10];
    await runPoll(h.deps);
    expect(h.notified).toEqual([]);
    s = setPath(s, 'notifications.outbound', true);
    h.deps.settings = s;
    const r = await runPoll(h.deps);
    expect(r.seeded).toContain('outbound');
    expect(h.notified).toEqual([]);
  });

  it('desativado por completo não consulta o Roblox', async () => {
    const h = harness(setPath(DEFAULT_SETTINGS, 'notifications.enabled', false), { inbound: [1] });
    let called = false;
    h.deps.listTrades = async () => {
      called = true;
      return { items: [], nextCursor: null };
    };
    const r = await runPoll(h.deps);
    expect(r.skipped).toBe(true);
    expect(called).toBe(false);
  });

  it('erro de rede não marca trades como vistas pela metade', async () => {
    const h = harness(DEFAULT_SETTINGS, { inbound: [1] });
    await runPoll(h.deps);
    h.deps.listTrades = async () => {
      throw new Error('net');
    };
    await expect(runPoll(h.deps)).rejects.toThrow();
    expect(h.getSeen().ids.inbound).toEqual([1]);
  });
});

describe('texto da notificação', () => {
  const ev = evaluateTrade(
    { items: [{ instanceId: 'a', rap: 51087, value: 55000 }], robux: 0 },
    { items: [{ instanceId: 'b', rap: 54697, value: 60000 }], robux: 0 },
  );

  it('inbound: oferecido = o que você recebe, solicitado = o que você dá', () => {
    const c = buildNotificationContent('inbound', summary(1), ev, DEFAULT_SETTINGS);
    expect(c.title).toBe('Nova trade de User 1');
    expect(c.message).toContain('Oferecido: 60.000');
    expect(c.message).toContain('Solicitado: 55.000');
    expect(c.message).toContain('+5.000 (+9,1%)');
  });

  it('modo RAP e modo ambos', () => {
    const rap = buildNotificationContent('completed', summary(1), ev, setPath(DEFAULT_SETTINGS, 'notifications.display', 'rap'));
    expect(rap.message).toContain('+3.610');
    const both = buildNotificationContent('completed', summary(1), ev, setPath(DEFAULT_SETTINGS, 'notifications.display', 'both'));
    expect(both.message).toContain('Value +5.000');
    expect(both.message).toContain('RAP +3.610');
  });

  it('minimalista e inglês', () => {
    let s = setPath(DEFAULT_SETTINGS, 'notifications.minimal', true);
    s = setPath(s, 'language', 'en');
    const c = buildNotificationContent('inbound', summary(1), ev, s);
    expect(c.title).toBe('User 1');
    expect(c.message).toBe('Result: +5,000 (+9.1%)');
  });

  it('sem avaliação ainda mostra a notificação', () => {
    const c = buildNotificationContent('inbound', summary(1), null, DEFAULT_SETTINGS);
    expect(c.message).toBe('Valores indisponíveis no momento');
  });
});
