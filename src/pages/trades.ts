import { loadSettings, onSettingsChanged } from '../shared/settings';
import { isTradeTab } from '../shared/types';
import { h } from '../ui/dom';
import { DemoSource, LiveSource } from '../ui/sources';
import { TRADE_VIEW_CSS, TradeView } from '../ui/tradeView';

/** Página interna da extensão (trades.html). ?demo=1 força o modo demonstração. */
async function main(): Promise<void> {
  const params = new URLSearchParams(location.search);
  const forceDemo = params.get('demo') === '1';
  let settings = await loadSettings();
  document.documentElement.lang = settings.language;
  document.head.appendChild(h('style', null, TRADE_VIEW_CSS));
  const container = document.getElementById('app')!;
  container.classList.add('st-scope');

  const demo = () => forceDemo || settings.demoMode;
  const source = () => (demo() ? new DemoSource(() => settings.tradePage.compareBy) : new LiveSource());
  const view = new TradeView({ container, source: source(), settings });

  const tab = params.get('tab');
  const id = Number(params.get('trade'));
  void view.load(isTradeTab(tab) ? tab : 'inbound', Number.isSafeInteger(id) && id > 0 ? id : null);

  onSettingsChanged((s) => {
    const wasDemo = demo();
    settings = s;
    view.setSettings(s);
    if (demo() !== wasDemo) view.setSource(source());
  });
}

void main();
