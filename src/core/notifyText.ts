import { formatDiff, formatNumber } from '../shared/format';
import { t } from '../shared/i18n';
import type { Settings } from '../shared/settings';
import type { TradeEvaluation, TradeSummary, TradeTab } from '../shared/types';
import { sideTotal } from './calc';

export interface NotificationContent {
  title: string;
  message: string;
  contextMessage: string | undefined;
  voiceText: string;
}

/** Monta o texto da notificação (função pura, testável). */
export function buildNotificationContent(
  tab: TradeTab,
  summary: TradeSummary,
  ev: TradeEvaluation | null,
  settings: Settings,
): NotificationContent {
  const lang = settings.language;
  const n = settings.notifications;
  const user = summary.partner.displayName || summary.partner.name;
  const titleKey = tab === 'outbound' ? 'nOutbound' : tab === 'completed' ? 'nCompleted' : 'nInbound';
  const voiceKey = tab === 'outbound' ? 'nVoiceOutbound' : tab === 'completed' ? 'nVoiceCompleted' : 'nVoice';
  const title = t(lang, titleKey, { user });
  const voiceText = t(lang, voiceKey, { user });

  if (!ev) {
    return { title, message: t(lang, 'nNoValues'), contextMessage: `@${summary.partner.name}`, voiceText };
  }

  const pct = settings.tradePage.showPercent;
  const lines: string[] = [];
  const resultParts: string[] = [];
  const modes = n.display === 'both' ? (['value', 'rap'] as const) : ([n.display] as const);

  for (const mode of modes) {
    const label = mode === 'rap' ? 'RAP' : 'Value';
    const give = formatNumber(sideTotal(ev.give, mode), lang);
    const get = formatNumber(sideTotal(ev.receive, mode), lang);
    const d = mode === 'rap' ? ev.rapDiff : ev.estimateDiff;
    if (tab === 'inbound') {
      // Perspectiva do usuário: o parceiro OFERECE o que você recebe e SOLICITA o que você dá.
      lines.push(`${label} · ${t(lang, 'nOffered')}: ${get} · ${t(lang, 'nRequested')}: ${give}`);
    } else {
      lines.push(`${label} · ${t(lang, 'nYouGive')}: ${give} · ${t(lang, 'nYouGet')}: ${get}`);
    }
    resultParts.push(`${modes.length > 1 ? label + ' ' : ''}${formatDiff(d, lang, pct)}`);
  }

  const flag = ev.incomplete ? ' *' : '';
  const result = `${t(lang, 'nResult')}: ${resultParts.join(' · ')}${flag}`;
  const context = ev.incomplete ? t(lang, 'incomplete') : ev.usesRapEstimate ? t(lang, 'estimated') : `@${summary.partner.name}`;

  if (n.minimal) {
    return { title: user, message: result, contextMessage: undefined, voiceText };
  }
  return { title, message: [...lines, result].join('\n'), contextMessage: context, voiceText };
}
