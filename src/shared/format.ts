import type { Language } from './settings';
import type { Diff } from './types';
import { t } from './i18n';

const nf = new Map<string, Intl.NumberFormat>();
function fmt(lang: Language): Intl.NumberFormat {
  let f = nf.get(lang);
  if (!f) {
    f = new Intl.NumberFormat(lang, { maximumFractionDigits: 0 });
    nf.set(lang, f);
  }
  return f;
}

export function formatNumber(n: number, lang: Language): string {
  return fmt(lang).format(Math.round(n));
}

export function formatSigned(n: number, lang: Language): string {
  const r = Math.round(n);
  if (r === 0) return '0';
  return (r > 0 ? '+' : '-') + formatNumber(Math.abs(r), lang);
}

/** Porcentagem com uma casa quando < 10%, sem casa caso contrário. null => "—". */
export function formatPct(pct: number | null, lang: Language): string {
  if (pct === null || !Number.isFinite(pct)) return '—';
  const abs = Math.abs(pct);
  const digits = abs < 10 && abs !== 0 ? 1 : 0;
  const s = new Intl.NumberFormat(lang, { maximumFractionDigits: digits, minimumFractionDigits: 0 }).format(abs);
  if (Number(abs.toFixed(digits)) === 0) return '0%';
  return `${pct > 0 ? '+' : '-'}${s}%`;
}

export function formatDiff(d: Diff, lang: Language, withPct = true): string {
  const base = formatSigned(d.abs, lang);
  // Sem base de comparação (deu 0) a porcentagem não existe: mostra só o número.
  return withPct && d.pct !== null ? `${base} (${formatPct(d.pct, lang)})` : base;
}

export function timeAgo(iso: string | null, now: number, lang: Language): string {
  if (!iso) return '';
  const ts = Date.parse(iso);
  if (Number.isNaN(ts)) return '';
  const diff = Math.max(0, now - ts);
  const min = Math.floor(diff / 60000);
  if (min < 1) return t(lang, 'ago_now');
  if (min < 60) return t(lang, 'ago_min', { n: min });
  const h = Math.floor(min / 60);
  if (h < 24) return t(lang, 'ago_hour', { n: h });
  const d = Math.floor(h / 24);
  return t(lang, d === 1 ? 'ago_day' : 'ago_days', { n: d });
}

export function formatDateTime(ts: number | null, lang: Language): string | null {
  if (!ts) return null;
  return new Intl.DateTimeFormat(lang, { dateStyle: 'short', timeStyle: 'short' }).format(new Date(ts));
}
