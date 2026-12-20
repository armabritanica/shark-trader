import { formatDateTime } from '../shared/format';
import { isMessageKey, t, type MessageKey } from '../shared/i18n';
import { sendRequest } from '../shared/messages';
import { getPath, loadSettings, onSettingsChanged, saveSettings, setPath, type Settings } from '../shared/settings';
import type { StatusInfo } from '../shared/types';
import { DemoSource } from '../ui/sources';
import { errorText } from '../ui/errors';

let settings: Settings;
const $ = <T extends Element = HTMLElement>(sel: string) => document.querySelector<T>(sel);
const $$ = <T extends Element = HTMLElement>(sel: string) => Array.from(document.querySelectorAll<T>(sel));
const tr = (k: MessageKey, v?: Record<string, string | number>) => t(settings.language, k, v);

function applyI18n(): void {
  document.documentElement.lang = settings.language;
  for (const el of $$('[data-i18n]')) {
    const k = el.dataset.i18n!;
    if (isMessageKey(k)) el.textContent = tr(k);
  }
  for (const el of $$('[data-i18n-title]')) {
    const k = el.dataset.i18nTitle!;
    if (isMessageKey(k)) el.title = tr(k);
  }
}

function render(): void {
  applyI18n();
  for (const input of $$<HTMLInputElement>('input.switch[data-key]')) {
    input.checked = getPath(settings, input.dataset.key!) === true;
  }
  for (const seg of $$('.seg[data-key]')) {
    const cur = String(getPath(settings, seg.dataset.key!));
    for (const b of Array.from(seg.querySelectorAll<HTMLButtonElement>('button[data-value]'))) {
      b.classList.toggle('active', b.dataset.value === cur);
      b.setAttribute('aria-pressed', String(b.dataset.value === cur));
    }
  }
  for (const el of $$('[data-requires]')) {
    const on = getPath(settings, el.dataset.requires!) === true;
    el.classList.toggle(el.classList.contains('card') ? 'disabled' : 'hidden', !on);
  }
  $('#provider-note')!.textContent = settings.valueProvider === 'none' ? tr('providerNoteNone') : tr('providerNoteRolimons');
}

async function update(path: string, value: unknown): Promise<void> {
  settings = setPath(settings, path, value);
  render();
  await saveSettings(settings);
}

function renderStatus(s: StatusInfo | null, err?: unknown): void {
  const acc = $('#status-account')!;
  acc.className = 'status';
  if (err) {
    acc.classList.add('bad');
    acc.textContent = errorText((k) => tr(k), err);
  } else if (!s || s.auth === 'unknown') acc.textContent = tr('authUnknown');
  else if (s.auth === 'ok' && s.user) {
    acc.classList.add('ok');
    acc.textContent = `${tr('connectedAs')} ${s.user.displayName} (@${s.user.name})`;
  } else if (s.auth === 'logged_out') {
    acc.classList.add('bad');
    acc.textContent = tr('loggedOut');
  } else {
    acc.classList.add('bad');
    acc.textContent = tr('authError');
  }
  const lang = settings.language;
  const poll = [`${tr('lastCheck')}: ${formatDateTime(s?.lastPollAt ?? null, lang) ?? tr('never')}`];
  if (s?.cooldownUntil && s.cooldownUntil > Date.now()) poll.push(`${tr('cooldown')} ${formatDateTime(s.cooldownUntil, lang)}`);
  $('#status-poll')!.textContent = poll.join(' · ');
  $('#status-values')!.textContent = s?.valuesProvider
    ? `${tr('valuesUpdated')}: ${formatDateTime(s.valuesUpdatedAt, lang) ?? tr('never')} · ${s.valuesCount} ${tr('itemsInDb')}`
    : '';
}

async function refreshStatus(): Promise<void> {
  try {
    const s = settings.demoMode ? await new DemoSource(() => 'value').getStatus() : await sendRequest<StatusInfo>({ type: 'status:get' });
    renderStatus(s);
  } catch (e) {
    renderStatus(null, e);
  }
}

function toast(msg: string): void {
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = msg;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 2200);
}

const ACTIONS: Record<string, (btn: HTMLButtonElement) => Promise<void>> = {
  'open-roblox': async () => void (await chrome.tabs.create({ url: 'https://www.roblox.com/trades' })),
  'open-ext': async () => void (await chrome.tabs.create({ url: chrome.runtime.getURL('trades.html') })),
  'open-demo': async () => void (await chrome.tabs.create({ url: chrome.runtime.getURL('trades.html?demo=1') })),
  privacy: async () => void (await chrome.tabs.create({ url: chrome.runtime.getURL('privacy.html') })),
  'test-notif': async () => {
    await sendRequest({ type: 'notify:test' });
  },
  'refresh-values': async () => {
    const s = await sendRequest<StatusInfo>({ type: 'values:refresh' });
    renderStatus(s);
    toast(tr('valuesUpdated'));
  },
};

async function main(): Promise<void> {
  settings = await loadSettings();
  if (new URLSearchParams(location.search).has('welcome')) document.body.classList.add('page');
  $('#version')!.textContent = `v${chrome.runtime.getManifest().version}`;
  render();

  for (const input of $$<HTMLInputElement>('input.switch[data-key]')) {
    input.addEventListener('change', () => void update(input.dataset.key!, input.checked));
  }
  for (const seg of $$('.seg[data-key]')) {
    seg.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-value]');
      if (!b) return;
      const raw = b.dataset.value!;
      void update(seg.dataset.key!, seg.dataset.type === 'number' ? Number(raw) : raw);
    });
  }
  for (const tab of $$<HTMLButtonElement>('.tab[data-tab]')) {
    tab.addEventListener('click', () => {
      for (const x of $$('.tab')) x.classList.toggle('active', x === tab);
      for (const p of $$('.panel')) p.classList.toggle('active', p.dataset.panel === tab.dataset.tab);
      if (tab.dataset.tab === 'data') void refreshStatus();
    });
  }
  for (const btn of $$<HTMLButtonElement>('[data-action]')) {
    btn.addEventListener('click', async () => {
      const fn = ACTIONS[btn.dataset.action!];
      if (!fn) return;
      btn.disabled = true;
      try {
        await fn(btn);
      } catch (e) {
        toast(errorText((k) => tr(k), e));
      } finally {
        btn.disabled = false;
      }
    });
  }
  onSettingsChanged((s) => {
    settings = s;
    render();
  });
  void refreshStatus();
}

void main();
