import { emptySeen, parseNotificationId, type SeenState } from '../core/dedupe';
import { HttpError } from '../core/http';
import { normalizeTradeDetail } from '../core/normalize';
import { buildEvaluatedTrade, NO_VALUES } from '../core/enrich';
import { getProvider } from '../providers/registry';
import { RobloxClient } from '../roblox/client';
import { isTrustedSender, parseRequest, type Request, type Response } from '../shared/messages';
import { loadSettings, onSettingsChanged, type Settings } from '../shared/settings';
import { EMPTY_STATUS, type StatusInfo, type TradeSummary, type TradeTab } from '../shared/types';
import { t } from '../shared/i18n';
import { DEMO_TRADES, DEMO_ME } from '../demo/data';
import { runPoll } from './poller';
import { showTradeNotifications, type NotifyInput } from './notifier';
import { TradeService } from './service';
import { ValuesStore } from './values';

const boundFetch = (url: string, init?: RequestInit) => fetch(url, init);
const client = new RobloxClient(boundFetch);
const values = new ValuesStore(boundFetch);
const service = new TradeService(client, values, loadSettings);

const ALARM_POLL = 'poll';
const ALARM_VALUES = 'values';

// ---------- estado/status ----------
async function getStatus(): Promise<StatusInfo> {
  const r = await chrome.storage.local.get('status');
  return { ...EMPTY_STATUS, ...(r.status as Partial<StatusInfo> | undefined) };
}
async function patchStatus(p: Partial<StatusInfo>): Promise<StatusInfo> {
  const s = { ...(await getStatus()), ...p };
  await chrome.storage.local.set({ status: s });
  return s;
}
async function loadSeen(): Promise<SeenState> {
  const r = await chrome.storage.local.get('seen');
  return (r.seen as SeenState | undefined) ?? emptySeen();
}
async function saveSeen(s: SeenState): Promise<void> {
  await chrome.storage.local.set({ seen: s });
}

function errorStatus(e: unknown): Partial<StatusInfo> {
  if (e instanceof HttpError) {
    if (e.kind === 'unauthorized') return { auth: 'logged_out', user: null, lastError: 'unauthorized' };
    if (e.kind === 'rate_limited') return { lastError: 'rate_limited', cooldownUntil: client.cooldown.activeUntil };
    return { auth: 'error', lastError: e.kind };
  }
  return { auth: 'error', lastError: 'network' };
}

// ---------- alarmes ----------
async function ensureAlarms(settings: Settings): Promise<void> {
  const poll = await chrome.alarms.get(ALARM_POLL);
  if (!poll || poll.periodInMinutes !== settings.pollMinutes) {
    await chrome.alarms.create(ALARM_POLL, { periodInMinutes: settings.pollMinutes, delayInMinutes: 0.5 });
  }
  if (!(await chrome.alarms.get(ALARM_VALUES))) {
    await chrome.alarms.create(ALARM_VALUES, { periodInMinutes: 30, delayInMinutes: 1 });
  }
}

let polling: Promise<void> | null = null;
function poll(): Promise<void> {
  // Trava simples: dois alarmes simultâneos não geram notificações duplicadas.
  if (polling) return polling;
  polling = (async () => {
    const settings = await loadSettings();
    if (settings.demoMode) return; // modo demo não consulta a conta
    try {
      await runPoll({
        settings,
        getMe: async () => {
          const me = await service.getMe();
          await patchStatus({ auth: 'ok', user: me });
          return me;
        },
        listTrades: (tab) => service.listTrades(tab, null, 10),
        loadSeen,
        saveSeen,
        notify: (tab, trades) => notifyTrades(tab, trades, settings),
      });
      await patchStatus({ lastPollAt: Date.now(), lastError: null, cooldownUntil: null });
    } catch (e) {
      await patchStatus({ lastPollAt: Date.now(), ...errorStatus(e) });
    }
  })().finally(() => {
    polling = null;
  });
  return polling;
}

async function notifyTrades(tab: TradeTab, trades: TradeSummary[], settings: Settings): Promise<void> {
  const inputs: NotifyInput[] = [];
  const avatars = await service.getAvatars(trades.map((x) => x.partner.id)).catch(() => ({}) as Record<number, string>);
  for (const [i, summary] of trades.entries()) {
    let evaluation = null;
    if (i < 3) {
      try {
        evaluation = (await service.getTrade(summary.id, tab)).evaluation;
      } catch {
        evaluation = null; // notifica mesmo sem valores
      }
    }
    inputs.push({ tab, summary, evaluation, avatarUrl: avatars[summary.partner.id] ?? null });
  }
  await showTradeNotifications(inputs, settings);
}

async function refreshValues(force: boolean): Promise<void> {
  const settings = await loadSettings();
  const provider = getProvider(settings.valueProvider);
  try {
    await values.refresh(provider, force);
  } finally {
    await patchStatus({
      valuesProvider: provider?.label ?? null,
      valuesUpdatedAt: values.updatedAt,
      valuesCount: provider ? values.count : 0,
    });
  }
}

async function testNotification(): Promise<void> {
  const settings = await loadSettings();
  const raw = DEMO_TRADES.inbound[0]!;
  const trade = normalizeTradeDetail(raw.detail, DEMO_ME.id, raw.summary);
  const ev = buildEvaluatedTrade(trade, NO_VALUES, new Map(), {
    compareBy: settings.tradePage.compareBy,
    partnerAvatar: null,
    source: 'demo',
  });
  const summary = { ...raw.summary, partner: { ...raw.summary.partner, displayName: t(settings.language, 'nTestUser') } };
  await showTradeNotifications([{ tab: 'inbound', summary, evaluation: ev.evaluation, avatarUrl: null }], settings);
}

// ---------- mensagens ----------
async function handle(req: Request): Promise<unknown> {
  switch (req.type) {
    case 'status:get': {
      const settings = await loadSettings();
      if (!settings.demoMode) {
        try {
          const me = await service.getMe();
          await patchStatus({ auth: 'ok', user: me });
        } catch (e) {
          await patchStatus(errorStatus(e));
        }
      }
      await values.ensureLoaded(getProvider(settings.valueProvider));
      return patchStatus({
        valuesProvider: getProvider(settings.valueProvider)?.label ?? null,
        valuesUpdatedAt: values.updatedAt,
        valuesCount: values.count,
        cooldownUntil: client.cooldown.activeUntil,
      });
    }
    case 'trades:list':
      return service.listTrades(req.tab, req.cursor);
    case 'trade:get':
      return service.getTrade(req.id, req.tab);
    case 'avatars:get':
      return service.getAvatars(req.userIds);
    case 'values:refresh':
      await refreshValues(true);
      return getStatus();
    case 'notify:test':
      await testNotification();
      return true;
  }
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg && typeof msg === 'object' && (msg as { target?: unknown }).target === 'offscreen') return false;
  if (!isTrustedSender(sender, chrome.runtime.id)) return false;
  const req = parseRequest(msg);
  if (!req) {
    sendResponse({ ok: false, error: { kind: 'invalid_request', message: 'invalid request' } } satisfies Response);
    return false;
  }
  handle(req).then(
    (data) => sendResponse({ ok: true, data } satisfies Response),
    (e: unknown) => {
      const kind = e instanceof HttpError ? e.kind : 'network';
      if (e instanceof HttpError && e.kind === 'unauthorized') void patchStatus(errorStatus(e));
      sendResponse({ ok: false, error: { kind, message: e instanceof Error ? e.message : String(e) } } satisfies Response);
    },
  );
  return true; // resposta assíncrona
});

// ---------- eventos ----------
chrome.alarms.onAlarm.addListener((a) => {
  if (a.name === ALARM_POLL) void poll();
  if (a.name === ALARM_VALUES) void refreshValues(false).catch(() => undefined);
});

chrome.notifications.onClicked.addListener((id) => {
  const parsed = parseNotificationId(id);
  const url = parsed
    ? `https://www.roblox.com/trades#shark=${parsed.tradeId}&tab=${parsed.tab}`
    : 'https://www.roblox.com/trades';
  void chrome.tabs.create({ url });
  chrome.notifications.clear(id);
});

chrome.runtime.onInstalled.addListener(async (details) => {
  const settings = await loadSettings();
  await ensureAlarms(settings);
  // Semeia o estado: a primeira rodada só memoriza as trades existentes.
  void poll();
  void refreshValues(false).catch(() => undefined);
  if (details.reason === 'install') {
    void chrome.tabs.create({ url: chrome.runtime.getURL('popup.html?welcome=1') });
  }
});

chrome.runtime.onStartup.addListener(async () => {
  await ensureAlarms(await loadSettings());
});

onSettingsChanged(async (s) => {
  await ensureAlarms(s);
  await refreshValues(false).catch(() => undefined);
});
