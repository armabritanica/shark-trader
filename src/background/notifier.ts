import { notificationId } from '../core/dedupe';
import { buildNotificationContent } from '../core/notifyText';
import type { Settings } from '../shared/settings';
import { t } from '../shared/i18n';
import type { TradeEvaluation, TradeSummary, TradeTab } from '../shared/types';

const MAX_PER_ROUND = 3;
const ICON = 'icons/icon128.png';

export interface NotifyInput {
  tab: TradeTab;
  summary: TradeSummary;
  evaluation: TradeEvaluation | null;
  avatarUrl: string | null;
}

/** Mostra notificações (no máximo 3 individuais por rodada + 1 resumo). */
export async function showTradeNotifications(items: NotifyInput[], settings: Settings): Promise<void> {
  const shown = items.slice(0, MAX_PER_ROUND);
  for (const it of shown) {
    const c = buildNotificationContent(it.tab, it.summary, it.evaluation, settings);
    const icon =
      settings.notifications.showAvatar && it.avatarUrl
        ? ((await avatarDataUrl(it.avatarUrl, settings.notifications.avatarShape).catch(() => null)) ?? ICON)
        : ICON;
    await createNotification(notificationId(it.tab, it.summary.id), {
      type: 'basic',
      iconUrl: icon,
      title: c.title,
      message: c.message,
      contextMessage: c.contextMessage,
      priority: 1,
      silent: true, // o som (opcional) é tocado por nós, para respeitar a configuração
    });
  }
  const extra = items.length - shown.length;
  if (extra > 0) {
    await createNotification(`st|more|${Date.now()}`, {
      type: 'basic',
      iconUrl: ICON,
      title: t(settings.language, 'nMore', { n: extra }),
      message: t(settings.language, 'nMoreMsg'),
      silent: true,
    });
  }
  if (shown.length) {
    if (settings.notifications.sound) await playSound().catch(() => undefined);
    if (settings.notifications.voice && shown[0]) {
      const c = buildNotificationContent(shown[0].tab, shown[0].summary, null, settings);
      speak(c.voiceText, settings.language);
    }
  }
}

function createNotification(id: string, opts: chrome.notifications.NotificationCreateOptions): Promise<void> {
  return new Promise((resolve) => {
    chrome.notifications.create(id, opts, () => {
      void chrome.runtime.lastError; // ex.: notificações desativadas no sistema
      resolve();
    });
  });
}

function speak(text: string, lang: Settings['language']): void {
  try {
    chrome.tts?.speak(text, { lang: lang === 'en' ? 'en-US' : 'pt-BR', rate: 1.0, enqueue: false });
  } catch {
    /* TTS indisponível neste navegador */
  }
}

async function playSound(): Promise<void> {
  if (!chrome.offscreen) return;
  const has = (await chrome.runtime.getContexts?.({ contextTypes: [chrome.runtime.ContextType.OFFSCREEN_DOCUMENT] }))?.length;
  if (!has) {
    await chrome.offscreen.createDocument({
      url: 'offscreen.html',
      reasons: [chrome.offscreen.Reason.AUDIO_PLAYBACK],
      justification: 'Tocar o som opcional de notificação de trade',
    });
  }
  await chrome.runtime.sendMessage({ target: 'offscreen', type: 'play-sound' });
}

/** Baixa o avatar do CDN do Roblox e recorta em círculo/quadrado (data URL local). */
async function avatarDataUrl(url: string, shape: 'round' | 'square'): Promise<string> {
  const res = await fetch(url, { credentials: 'omit' });
  if (!res.ok) throw new Error('avatar');
  const bmp = await createImageBitmap(await res.blob());
  const size = 128;
  const canvas = new OffscreenCanvas(size, size);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('canvas');
  ctx.save();
  ctx.beginPath();
  if (shape === 'round') ctx.arc(size / 2, size / 2, size / 2, 0, Math.PI * 2);
  else ctx.roundRect(0, 0, size, size, 18);
  ctx.clip();
  ctx.fillStyle = '#12284d';
  ctx.fillRect(0, 0, size, size);
  ctx.drawImage(bmp, 0, 0, size, size);
  ctx.restore();
  const blob = await canvas.convertToBlob({ type: 'image/png' });
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return `data:image/png;base64,${btoa(bin)}`;
}
