import { describe, expect, it } from 'vitest';
import { backoffDelay, Cooldown, fetchJson, HttpError, parseRetryAfter, RateLimiter } from '../src/core/http';
import { RobloxClient, isSafeImageUrl } from '../src/roblox/client';
import { isTrustedSender, parseRequest } from '../src/shared/messages';
import { DEFAULT_SETTINGS, mergeSettings, setPath } from '../src/shared/settings';
import { formatPct, formatSigned, timeAgo } from '../src/shared/format';

const json = (status: number, body: unknown, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers });
const noSleep = { retries: 2, baseDelayMs: 1, maxDelayMs: 5, sleep: async () => undefined };

describe('HTTP com tentativas', () => {
  it('repete em 429/5xx e depois tem sucesso', async () => {
    const queue = [json(429, {}), json(503, {}), json(200, { ok: 1 })];
    let calls = 0;
    const r = await fetchJson(async () => (calls++, queue.shift()!), 'https://x', {}, noSleep);
    expect(r).toEqual({ ok: 1 });
    expect(calls).toBe(3);
  });

  it('não repete 401 nem 403', async () => {
    for (const [status, kind] of [[401, 'unauthorized'], [403, 'forbidden']] as const) {
      let calls = 0;
      const p = fetchJson(async () => (calls++, json(status, {})), 'https://x', {}, noSleep);
      await expect(p).rejects.toMatchObject({ kind });
      expect(calls).toBe(1);
    }
  });

  it('desiste após o limite de tentativas', async () => {
    let calls = 0;
    await expect(fetchJson(async () => (calls++, json(429, {})), 'https://x', {}, noSleep)).rejects.toMatchObject({ kind: 'rate_limited' });
    expect(calls).toBe(3);
  });

  it('falha de rede é classificada', async () => {
    await expect(fetchJson(async () => { throw new TypeError('Failed to fetch'); }, 'https://x', {}, { ...noSleep, retries: 0 })).rejects.toMatchObject({ kind: 'network' });
  });

  it('espera progressiva com teto', () => {
    expect(backoffDelay(0, 1000, 30000, () => 0.5)).toBe(1000);
    expect(backoffDelay(3, 1000, 30000, () => 0.5)).toBe(8000);
    expect(backoffDelay(10, 1000, 30000, () => 0.5)).toBe(30000);
  });

  it('Retry-After em segundos', () => {
    expect(parseRetryAfter('5')).toBe(5000);
    expect(parseRetryAfter(null)).toBeNull();
  });

  it('fila respeita intervalo mínimo', async () => {
    let now = 0;
    const waits: number[] = [];
    const rl = new RateLimiter(400, () => now, async (ms) => { waits.push(ms); now += ms; });
    await Promise.all([rl.schedule(async () => 1), rl.schedule(async () => 2), rl.schedule(async () => 3)]);
    expect(waits).toEqual([400, 400]);
  });

  it('cliente entra em cooldown após 429 e não chama a API nesse período', async () => {
    let now = 1000;
    let calls = 0;
    const client = new RobloxClient(async () => (calls++, json(429, {})), { minIntervalMs: 0, retry: { ...noSleep, retries: 0 }, now: () => now, cooldownMs: 60000 });
    await expect(client.listTrades('inbound')).rejects.toBeInstanceOf(HttpError);
    await expect(client.listTrades('inbound')).rejects.toMatchObject({ kind: 'rate_limited' });
    expect(calls).toBe(1);
    now += 61000;
    await expect(client.listTrades('inbound')).rejects.toBeInstanceOf(HttpError);
    expect(calls).toBe(2);
    expect(new Cooldown(() => 0).activeUntil).toBeNull();
  });

  it('cliente usa v2 e cai para v1 quando v2 não existe', async () => {
    const urls: string[] = [];
    const client = new RobloxClient(async (u) => {
      urls.push(u);
      return u.includes('/v2/') ? json(404, {}) : json(200, { offers: [] });
    }, { minIntervalMs: 0, retry: noSleep });
    await client.getTradeDetailRaw(5);
    expect(urls).toEqual(['https://trades.roblox.com/v2/trades/5', 'https://trades.roblox.com/v1/trades/5']);
  });

  it('aceita apenas imagens do CDN do Roblox', () => {
    expect(isSafeImageUrl('https://tr.rbxcdn.com/abc/150/150/Image/Png')).toBe(true);
    expect(isSafeImageUrl('https://evil.com/x.png')).toBe(false);
    expect(isSafeImageUrl('javascript:alert(1)')).toBe(false);
  });
});

describe('validação de mensagens', () => {
  it('aceita mensagens válidas', () => {
    expect(parseRequest({ type: 'trades:list', tab: 'inbound', cursor: null })).toEqual({ type: 'trades:list', tab: 'inbound', cursor: null });
    expect(parseRequest({ type: 'trade:get', id: 123, tab: 'completed' })).toMatchObject({ id: 123 });
  });

  it('rejeita tipos, abas, IDs e cursores inválidos', () => {
    expect(parseRequest({ type: 'trade:accept', id: 1 })).toBeNull();
    expect(parseRequest({ type: 'trades:list', tab: 'all' })).toBeNull();
    expect(parseRequest({ type: 'trade:get', id: -1 })).toBeNull();
    expect(parseRequest({ type: 'trade:get', id: '1' })).toBeNull();
    expect(parseRequest({ type: 'trades:list', tab: 'inbound', cursor: '<script>' })).toBeNull();
    expect(parseRequest(null)).toBeNull();
  });

  it('só confia na própria extensão em páginas da extensão ou do roblox.com', () => {
    expect(isTrustedSender({ id: 'abc', url: 'chrome-extension://abc/popup.html' }, 'abc')).toBe(true);
    expect(isTrustedSender({ id: 'abc', url: 'https://www.roblox.com/trades' }, 'abc')).toBe(true);
    expect(isTrustedSender({ id: 'abc', url: 'https://evil.com/' }, 'abc')).toBe(false);
    expect(isTrustedSender({ id: 'outra', url: 'https://www.roblox.com/trades' }, 'abc')).toBe(false);
    expect(isTrustedSender({ id: 'abc', url: 'http://www.roblox.com/' }, 'abc')).toBe(false);
  });
});

describe('configurações', () => {
  it('mescla dados antigos/corrompidos com padrões', () => {
    const s = mergeSettings({ language: 'xx', pollMinutes: 0.1, notifications: { inbound: false, display: 'bogus' } });
    expect(s.language).toBe('pt-BR');
    expect(s.pollMinutes).toBe(DEFAULT_SETTINGS.pollMinutes);
    expect(s.notifications.inbound).toBe(false);
    expect(s.notifications.display).toBe('value');
    expect(mergeSettings(undefined)).toEqual(DEFAULT_SETTINGS);
  });

  it('setPath não altera o original e valida', () => {
    const s = setPath(DEFAULT_SETTINGS, 'tradePage.compareBy', 'rap');
    expect(s.tradePage.compareBy).toBe('rap');
    expect(DEFAULT_SETTINGS.tradePage.compareBy).toBe('value');
    expect(setPath(DEFAULT_SETTINGS, 'pollMinutes', 999).pollMinutes).toBe(2);
  });
});

describe('formatação', () => {
  it('porcentagens e sinais', () => {
    expect(formatPct(9.09, 'pt-BR')).toBe('+9,1%');
    expect(formatPct(-16.67, 'en')).toBe('-17%');
    expect(formatPct(0, 'en')).toBe('0%');
    expect(formatPct(null, 'en')).toBe('—');
    expect(formatSigned(-3610, 'pt-BR')).toBe('-3.610');
  });

  it('tempo desde a trade', () => {
    const now = Date.parse('2026-12-19T12:00:00Z');
    expect(timeAgo('2026-12-18T12:00:00Z', now, 'pt-BR')).toBe('1 dia');
    expect(timeAgo('2026-12-13T12:00:00Z', now, 'en')).toBe('6 days');
    expect(timeAgo(null, now, 'en')).toBe('');
  });
});
