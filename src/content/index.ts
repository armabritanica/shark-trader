import { loadSettings, onSettingsChanged, type Settings } from '../shared/settings';
import { t } from '../shared/i18n';
import { isTradeTab, type TradeTab } from '../shared/types';
import { h } from '../ui/dom';
import { DemoSource, LiveSource, type TradeDataSource } from '../ui/sources';
import { TRADE_VIEW_CSS, TradeView } from '../ui/tradeView';

/**
 * Content script de www.roblox.com/trades.
 * Em vez de depender das classes internas (instáveis) da página do Roblox, injeta UM único host com
 * Shadow DOM fechado: CSS isolado, nenhum elemento duplicado em navegação dinâmica, nada é lido da página.
 */
const HOST_ID = 'shark-trader-host';
const FLAG = '__sharkTraderMounted';

declare global {
  interface Window {
    [FLAG]?: boolean;
  }
}

function isTradesPath(path = location.pathname): boolean {
  return /^\/(?:[a-z]{2}(?:-[a-z]{2})?\/)?trades\/?$/i.test(path) || /\/trades(\/|$)/i.test(path);
}

function parseHash(): { tradeId: number; tab: TradeTab } | null {
  const m = /(?:^#|&)shark=(\d{1,20})(?:&tab=([a-z]+))?/.exec(location.hash);
  if (!m) return null;
  const tradeId = Number(m[1]);
  if (!Number.isSafeInteger(tradeId) || tradeId <= 0) return null;
  return { tradeId, tab: isTradeTab(m[2]) ? m[2] : 'inbound' };
}

async function main(): Promise<void> {
  if (window[FLAG] || document.getElementById(HOST_ID)) return;
  window[FLAG] = true;

  let settings: Settings = await loadSettings();
  const makeSource = (s: Settings): TradeDataSource => (s.demoMode ? new DemoSource(() => settings.tradePage.compareBy) : new LiveSource());

  const host = h('div', { id: HOST_ID });
  host.style.cssText = 'all: initial; position: fixed; z-index: 2147483000; top: 0; left: 0; width: 0; height: 0;';
  const shadow = host.attachShadow({ mode: 'closed' });
  shadow.appendChild(h('style', null, TRADE_VIEW_CSS));

  const overlay = h('div', { class: 'st-overlay st-hidden', role: 'dialog', 'aria-modal': 'true' });
  const launcher = h('button', { class: 'st-launcher', type: 'button' }, '🦈 ', t(settings.language, 'sharkView'));
  shadow.append(overlay, launcher);
  document.documentElement.appendChild(host);

  let view: TradeView | null = null;
  let prevOverflow = '';

  const open = (target?: { tradeId: number; tab: TradeTab } | null) => {
    if (!view) {
      view = new TradeView({ container: overlay, source: makeSource(settings), settings, onClose: close });
      void view.load(target?.tab ?? 'inbound', target?.tradeId ?? null);
    } else if (target) {
      void view.load(target.tab, target.tradeId);
    }
    if (overlay.classList.contains('st-hidden')) {
      prevOverflow = document.documentElement.style.overflow;
      document.documentElement.style.overflow = 'hidden';
    }
    overlay.classList.remove('st-hidden');
    launcher.classList.add('st-hidden');
  };

  function close(): void {
    overlay.classList.add('st-hidden');
    launcher.classList.toggle('st-hidden', !isTradesPath());
    document.documentElement.style.overflow = prevOverflow;
    if (parseHash()) history.replaceState(null, '', location.pathname + location.search);
  }

  launcher.addEventListener('click', () => open());
  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) close();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !overlay.classList.contains('st-hidden')) close();
  });
  window.addEventListener('hashchange', () => {
    const target = parseHash();
    if (target) open(target);
  });

  // Navegação dinâmica (SPA): mostra o botão só nas rotas de trades, sem recriar nada.
  let lastPath = location.pathname;
  const syncRoute = () => {
    if (location.pathname === lastPath) return;
    lastPath = location.pathname;
    if (!isTradesPath()) {
      if (!overlay.classList.contains('st-hidden')) close();
      launcher.classList.add('st-hidden');
    } else if (overlay.classList.contains('st-hidden')) {
      launcher.classList.remove('st-hidden');
    }
  };
  window.addEventListener('popstate', syncRoute);
  setInterval(syncRoute, 1000);

  onSettingsChanged((s) => {
    const demoChanged = s.demoMode !== settings.demoMode;
    settings = s;
    launcher.lastChild!.textContent = t(s.language, 'sharkView');
    if (view) {
      view.setSettings(s);
      if (demoChanged) view.setSource(makeSource(s));
    }
  });

  const target = parseHash();
  if (target || settings.tradePage.autoOpen) open(target);
}

void main().catch((e) => console.warn('[Shark Trader]', e));
