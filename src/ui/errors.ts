import type { MessageKey, Translator } from '../shared/i18n';

const ERR_KEY: Record<string, MessageKey> = {
  unauthorized: 'errUnauthorized',
  forbidden: 'errForbidden',
  rate_limited: 'errRateLimited',
  network: 'errNetwork',
  not_found: 'errNotFound',
};

/** Texto amigável para erros classificados (401, 403, 429, rede...). */
export const errorText = (tr: Translator, e: unknown): string =>
  tr(ERR_KEY[(e as { kind?: string } | null)?.kind ?? ''] ?? 'errGeneric');
