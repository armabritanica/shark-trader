import { isTradeTab, type TradeTab } from './types';
import type { ErrorKind } from '../core/http';

/** Mensagens aceitas pelo service worker. Qualquer outra coisa é descartada. */
export type Request =
  | { type: 'status:get' }
  | { type: 'trades:list'; tab: TradeTab; cursor: string | null }
  | { type: 'trade:get'; id: number; tab: TradeTab | null }
  | { type: 'avatars:get'; userIds: number[] }
  | { type: 'values:refresh' }
  | { type: 'notify:test' };

export type Response<T = unknown> =
  | { ok: true; data: T }
  | { ok: false; error: { kind: ErrorKind; message: string } };

const CURSOR_RE = /^[A-Za-z0-9_\-=+/.:]{1,512}$/;

export function parseRequest(x: unknown): Request | null {
  if (!x || typeof x !== 'object') return null;
  const m = x as Record<string, unknown>;
  switch (m.type) {
    case 'status:get':
    case 'values:refresh':
    case 'notify:test':
      return { type: m.type };
    case 'trades:list': {
      if (!isTradeTab(m.tab)) return null;
      const cursor = m.cursor == null ? null : m.cursor;
      if (cursor !== null && (typeof cursor !== 'string' || !CURSOR_RE.test(cursor))) return null;
      return { type: 'trades:list', tab: m.tab, cursor };
    }
    case 'trade:get': {
      if (!isSafeId(m.id)) return null;
      const tab = m.tab == null ? null : m.tab;
      if (tab !== null && !isTradeTab(tab)) return null;
      return { type: 'trade:get', id: m.id as number, tab };
    }
    case 'avatars:get': {
      if (!Array.isArray(m.userIds) || m.userIds.length > 100 || !m.userIds.every(isSafeId)) return null;
      return { type: 'avatars:get', userIds: m.userIds as number[] };
    }
    default:
      return null;
  }
}

export function isSafeId(x: unknown): x is number {
  return typeof x === 'number' && Number.isSafeInteger(x) && x > 0;
}

/** Aceita apenas mensagens desta extensão, vindas de páginas da extensão ou de www.roblox.com. */
export function isTrustedSender(sender: { id?: string; url?: string; origin?: string }, extensionId: string): boolean {
  if (sender.id !== extensionId) return false;
  const url = sender.url ?? '';
  if (url.startsWith(`chrome-extension://${extensionId}/`)) return true;
  try {
    const u = new URL(url);
    return u.protocol === 'https:' && u.hostname === 'www.roblox.com';
  } catch {
    return false;
  }
}

/** Envia uma mensagem ao service worker e desembrulha a resposta. */
export async function sendRequest<T>(req: Request): Promise<T> {
  const res = (await chrome.runtime.sendMessage(req)) as Response<T> | undefined;
  if (!res) throw Object.assign(new Error('no response'), { kind: 'network' as ErrorKind });
  if (!res.ok) throw Object.assign(new Error(res.error.message), { kind: res.error.kind });
  return res.data;
}
