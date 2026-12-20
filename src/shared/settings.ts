import type { CompareBy } from './types';

export type Language = 'pt-BR' | 'en';
export type NotificationDisplay = 'value' | 'rap' | 'both';
export type AvatarShape = 'round' | 'square';
export type ValueProviderId = 'rolimons' | 'none';

export interface Settings {
  language: Language;
  /** Usa dados fictícios em vez das APIs do Roblox. */
  demoMode: boolean;
  /** Intervalo de verificação de trades novas (minutos). */
  pollMinutes: number;
  valueProvider: ValueProviderId;
  notifications: {
    enabled: boolean;
    inbound: boolean;
    outbound: boolean;
    completed: boolean;
    display: NotificationDisplay;
    showAvatar: boolean;
    avatarShape: AvatarShape;
    sound: boolean;
    voice: boolean;
    minimal: boolean;
  };
  tradePage: {
    showValues: boolean;
    showPercent: boolean;
    showTags: boolean;
    showIndicators: boolean;
    compareBy: CompareBy;
    /** Abre a Visão Shark automaticamente ao entrar em roblox.com/trades. */
    autoOpen: boolean;
  };
}

export const POLL_OPTIONS = [1, 2, 5, 10] as const;

export const DEFAULT_SETTINGS: Settings = {
  language: 'pt-BR',
  demoMode: false,
  pollMinutes: 2,
  valueProvider: 'rolimons',
  notifications: {
    enabled: true,
    inbound: true,
    outbound: false,
    completed: true,
    display: 'value',
    showAvatar: true,
    avatarShape: 'round',
    sound: false,
    voice: false,
    minimal: false,
  },
  tradePage: {
    showValues: true,
    showPercent: true,
    showTags: true,
    showIndicators: true,
    compareBy: 'value',
    autoOpen: false,
  },
};

const bool = (v: unknown, d: boolean): boolean => (typeof v === 'boolean' ? v : d);
const oneOf = <T extends string>(v: unknown, opts: readonly T[], d: T): T =>
  typeof v === 'string' && (opts as readonly string[]).includes(v) ? (v as T) : d;
const obj = (v: unknown): Record<string, unknown> =>
  v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {};

/** Mescla dados salvos (possivelmente antigos ou corrompidos) com os padrões, validando cada campo. */
export function mergeSettings(raw: unknown): Settings {
  const r = obj(raw);
  const n = obj(r.notifications);
  const p = obj(r.tradePage);
  const d = DEFAULT_SETTINGS;
  const poll = typeof r.pollMinutes === 'number' && (POLL_OPTIONS as readonly number[]).includes(r.pollMinutes)
    ? r.pollMinutes
    : d.pollMinutes;
  return {
    language: oneOf(r.language, ['pt-BR', 'en'] as const, d.language),
    demoMode: bool(r.demoMode, d.demoMode),
    pollMinutes: poll,
    valueProvider: oneOf(r.valueProvider, ['rolimons', 'none'] as const, d.valueProvider),
    notifications: {
      enabled: bool(n.enabled, d.notifications.enabled),
      inbound: bool(n.inbound, d.notifications.inbound),
      outbound: bool(n.outbound, d.notifications.outbound),
      completed: bool(n.completed, d.notifications.completed),
      display: oneOf(n.display, ['value', 'rap', 'both'] as const, d.notifications.display),
      showAvatar: bool(n.showAvatar, d.notifications.showAvatar),
      avatarShape: oneOf(n.avatarShape, ['round', 'square'] as const, d.notifications.avatarShape),
      sound: bool(n.sound, d.notifications.sound),
      voice: bool(n.voice, d.notifications.voice),
      minimal: bool(n.minimal, d.notifications.minimal),
    },
    tradePage: {
      showValues: bool(p.showValues, d.tradePage.showValues),
      showPercent: bool(p.showPercent, d.tradePage.showPercent),
      showTags: bool(p.showTags, d.tradePage.showTags),
      showIndicators: bool(p.showIndicators, d.tradePage.showIndicators),
      compareBy: oneOf(p.compareBy, ['value', 'rap'] as const, d.tradePage.compareBy),
      autoOpen: bool(p.autoOpen, d.tradePage.autoOpen),
    },
  };
}

/** Lê/grava um caminho "a.b" em um objeto de configurações. */
export function getPath(s: Settings, path: string): unknown {
  return path.split('.').reduce<unknown>((acc, k) => (acc && typeof acc === 'object' ? (acc as Record<string, unknown>)[k] : undefined), s);
}

export function setPath(s: Settings, path: string, value: unknown): Settings {
  const clone = JSON.parse(JSON.stringify(s)) as Record<string, unknown>;
  const keys = path.split('.');
  let cur: Record<string, unknown> = clone;
  for (let i = 0; i < keys.length - 1; i++) {
    const k = keys[i]!;
    cur[k] = obj(cur[k]);
    cur = cur[k] as Record<string, unknown>;
  }
  cur[keys[keys.length - 1]!] = value;
  return mergeSettings(clone);
}

const KEY = 'settings';

/** chrome.storage.sync persiste entre sessões e sincroniza entre dispositivos do usuário. */
export async function loadSettings(): Promise<Settings> {
  try {
    const res = await chrome.storage.sync.get(KEY);
    return mergeSettings(res[KEY]);
  } catch {
    const res = await chrome.storage.local.get(KEY);
    return mergeSettings(res[KEY]);
  }
}

export async function saveSettings(s: Settings): Promise<void> {
  const clean = mergeSettings(s);
  try {
    await chrome.storage.sync.set({ [KEY]: clean });
  } catch {
    await chrome.storage.local.set({ [KEY]: clean });
  }
}

export function onSettingsChanged(cb: (s: Settings) => void): void {
  chrome.storage.onChanged.addListener((changes, area) => {
    if ((area === 'sync' || area === 'local') && changes[KEY]) cb(mergeSettings(changes[KEY].newValue));
  });
}
