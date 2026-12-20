import { sideTotal } from '../core/calc';
import { formatDateTime, formatDiff, formatNumber, timeAgo } from '../shared/format';
import { translator, type Translator } from '../shared/i18n';
import type { Settings } from '../shared/settings';
import { TRADE_TABS, type Diff, type EnrichedItem, type EvaluatedTrade, type Outcome, type SideTotals, type TradeSummary, type TradeTab } from '../shared/types';
import { clear, h, safeHref, safeImg } from './dom';
import type { TradeDataSource } from './sources';
import { errorText } from './errors';
import css from './trade-view.css';

export const TRADE_VIEW_CSS = css;

export interface TradeViewOptions {
  container: HTMLElement;
  source: TradeDataSource;
  settings: Settings;
  /** Mostra botão de fechar (overlay na página do Roblox). */
  onClose?: () => void;
}

type RowState = { summary: TradeSummary; ev?: EvaluatedTrade; error?: string };

/**
 * Visão Shark: lista lateral (abas Received/Sent/Completed/Closed) + detalhe da trade,
 * com visual no estilo da página de trades do Roblox.
 * Usada no overlay de roblox.com/trades e na página interna da extensão.
 */
export class TradeView {
  private tab: TradeTab = 'inbound';
  private rows: RowState[] = [];
  private avatars: Record<number, string> = {};
  private cursor: string | null = null;
  private selected: number | null = null;
  private generation = 0;
  private listLoading = false;
  private listError: string | null = null;
  private detailCache = new Map<number, EvaluatedTrade>();
  private tr: Translator;

  private els: { root: HTMLElement; tabs: HTMLElement; list: HTMLElement; detail: HTMLElement };

  constructor(private readonly opts: TradeViewOptions) {
    this.tr = translator(opts.settings.language);
    const root = h('div', { class: 'st-app' });
    this.els = {
      root,
      tabs: h('div', { class: 'st-tabs', role: 'tablist' }),
      list: h('div', { class: 'st-list-rows' }),
      detail: h('main', { class: 'st-detail' }),
    };
    opts.container.appendChild(root);
    this.renderShell();
  }

  get settings(): Settings {
    return this.opts.settings;
  }

  setSettings(s: Settings): void {
    const langChanged = s.language !== this.opts.settings.language;
    const compareChanged = s.tradePage.compareBy !== this.opts.settings.tradePage.compareBy;
    this.opts.settings = s;
    this.tr = translator(s.language);
    if (compareChanged) {
      this.detailCache.clear();
      void this.load(this.tab, this.selected);
      return;
    }
    if (langChanged) this.renderShell();
    this.renderList();
    this.renderDetail();
  }

  setSource(src: TradeDataSource): void {
    this.opts.source = src;
    this.detailCache.clear();
    this.renderShell();
    void this.load(this.tab, null);
  }

  destroy(): void {
    this.generation++;
    this.els.root.remove();
  }

  // ---------- estrutura ----------
  private renderShell(): void {
    const tr = this.tr;
    const { root } = this.els;
    clear(root);
    const demo = this.opts.source.mode === 'demo';
    const aside = h(
      'aside',
      { class: 'st-list' },
      h(
        'div',
        { class: 'st-list-head' },
        h('h1', null, 'Trades'),
        demo ? h('span', { class: 'st-badge-demo', title: tr('demoBadge') }, 'DEMO') : null,
        h('div', { class: 'st-spacer' }),
        h('button', { class: 'st-icon-btn', type: 'button', title: tr('refresh'), 'aria-label': tr('refresh'), onclick: () => this.refresh() }, '⟳'),
        this.opts.onClose
          ? h('button', { class: 'st-icon-btn', type: 'button', title: tr('close'), 'aria-label': tr('close'), onclick: () => this.opts.onClose?.() }, '✕')
          : null,
      ),
      this.els.tabs,
      this.els.list,
    );
    root.append(h('div', { class: 'st-body' }, aside, this.els.detail));
    this.renderTabs();
    this.renderList();
    this.renderDetail();
  }

  private renderTabs(): void {
    clear(this.els.tabs);
    for (const tab of TRADE_TABS) {
      this.els.tabs.appendChild(
        h(
          'button',
          {
            type: 'button',
            role: 'tab',
            class: `st-tab${tab === this.tab ? ' active' : ''}`,
            'aria-selected': tab === this.tab ? 'true' : 'false',
            onclick: () => void this.load(tab, null),
          },
          this.tr(tab),
        ),
      );
    }
  }

  // ---------- dados ----------
  refresh(): void {
    this.detailCache.clear();
    void this.load(this.tab, this.selected);
  }

  async load(tab: TradeTab, selectId: number | null): Promise<void> {
    const gen = ++this.generation;
    this.tab = tab;
    this.rows = [];
    this.cursor = null;
    this.selected = selectId;
    this.listError = null;
    this.listLoading = true;
    this.renderTabs();
    this.renderList();
    this.renderDetail();
    try {
      const page = await this.opts.source.listTrades(tab, null);
      if (gen !== this.generation) return;
      this.rows = page.items.map((summary) => ({ summary }));
      this.avatars = { ...this.avatars, ...page.avatars };
      this.cursor = page.nextCursor;
      if (this.selected === null && this.rows[0]) this.selected = this.rows[0].summary.id;
    } catch (e) {
      if (gen !== this.generation) return;
      this.listError = errorText(this.tr, e);
    } finally {
      if (gen === this.generation) {
        this.listLoading = false;
        this.renderList();
        this.renderDetail();
      }
    }
    if (gen === this.generation) {
      if (this.selected !== null) void this.ensureDetail(this.selected, gen);
      void this.fillRows(gen);
    }
  }

  private async loadMore(): Promise<void> {
    if (!this.cursor || this.listLoading) return;
    const gen = this.generation;
    this.listLoading = true;
    this.renderList();
    try {
      const page = await this.opts.source.listTrades(this.tab, this.cursor);
      if (gen !== this.generation) return;
      const known = new Set(this.rows.map((r) => r.summary.id));
      this.rows.push(...page.items.filter((s) => !known.has(s.id)).map((summary) => ({ summary })));
      this.avatars = { ...this.avatars, ...page.avatars };
      this.cursor = page.nextCursor;
    } catch (e) {
      if (gen === this.generation) this.listError = errorText(this.tr, e);
    } finally {
      if (gen === this.generation) {
        this.listLoading = false;
        this.renderList();
      }
    }
    if (gen === this.generation) void this.fillRows(gen);
  }

  /** Busca os detalhes das linhas uma a uma (a fila do service worker controla o ritmo). */
  private async fillRows(gen: number): Promise<void> {
    for (const row of this.rows) {
      if (gen !== this.generation) return;
      if (row.ev || row.error) continue;
      await this.ensureDetail(row.summary.id, gen);
    }
  }

  private async ensureDetail(id: number, gen: number): Promise<void> {
    const row = this.rows.find((r) => r.summary.id === id);
    const cached = this.detailCache.get(id);
    if (cached) {
      if (row) row.ev = cached;
      return;
    }
    try {
      const ev = await this.opts.source.getTrade(id, this.tab);
      if (gen !== this.generation) return;
      this.detailCache.set(id, ev);
      if (row) row.ev = ev;
    } catch (e) {
      if (gen !== this.generation) return;
      if (row) row.error = errorText(this.tr, e);
      // 429: para de buscar o resto da lista para não piorar o limite.
      if ((e as { kind?: string })?.kind === 'rate_limited') this.generation++;
    }
    if (row) this.updateRow(row);
    if (id === this.selected) this.renderDetail();
  }

  private select(id: number): void {
    this.selected = id;
    this.renderList();
    this.renderDetail();
    void this.ensureDetail(id, this.generation);
  }

  // ---------- lista ----------
  private rowEls = new Map<number, HTMLElement>();

  private renderList(): void {
    const { list } = this.els;
    clear(list);
    this.rowEls.clear();
    if (this.listError) list.appendChild(h('div', { class: 'st-msg st-msg-error' }, this.listError, h('button', { class: 'st-btn', type: 'button', onclick: () => this.refresh() }, this.tr('retry'))));
    if (!this.rows.length && this.listLoading) list.appendChild(h('div', { class: 'st-msg' }, this.tr('loading')));
    if (!this.rows.length && !this.listLoading && !this.listError) list.appendChild(h('div', { class: 'st-msg' }, this.tr('noTrades')));
    for (const row of this.rows) {
      const el = this.buildRow(row);
      this.rowEls.set(row.summary.id, el);
      list.appendChild(el);
    }
    if (this.cursor) {
      list.appendChild(h('button', { class: 'st-btn st-more', type: 'button', disabled: this.listLoading, onclick: () => void this.loadMore() }, this.listLoading ? this.tr('loading') : this.tr('loadMore')));
    }
  }

  private updateRow(row: RowState): void {
    const old = this.rowEls.get(row.summary.id);
    if (!old) return;
    const el = this.buildRow(row);
    old.replaceWith(el);
    this.rowEls.set(row.summary.id, el);
  }

  private buildRow(row: RowState): HTMLElement {
    const s = this.settings.tradePage;
    const lang = this.settings.language;
    const { summary, ev } = row;
    const outcome: Outcome = ev ? ev.evaluation.outcome : 'unknown';
    const by = s.compareBy;
    const numbers =
      ev && s.showValues
        ? h(
            'div',
            { class: 'st-row-nums' },
            h('span', { title: this.tr('give') }, formatNumber(sideTotal(ev.evaluation.give, by), lang)),
            h('span', { title: this.tr('get') }, formatNumber(sideTotal(ev.evaluation.receive, by), lang)),
          )
        : h('div', { class: 'st-row-nums st-dim' }, row.error ? '!' : ev ? '' : '…');
    return h(
      'button',
      {
        type: 'button',
        class: `st-row${summary.id === this.selected ? ' selected' : ''}`,
        onclick: () => this.select(summary.id),
        title: row.error ?? '',
      },
      this.avatar(summary.partner.id, 'st-row-avatar'),
      h(
        'div',
        { class: 'st-row-main' },
        h('div', { class: 'st-row-name' }, summary.partner.displayName),
        h('div', { class: 'st-row-status' }, summary.status),
      ),
      h(
        'div',
        { class: 'st-row-side' },
        h('div', { class: 'st-row-time' }, timeAgo(summary.created, Date.now(), lang)),
        h('div', { class: 'st-row-values' }, s.showIndicators ? h('span', { class: `st-bar st-${outcome}`, 'aria-label': outcome }) : null, numbers),
      ),
    );
  }

  private avatar(userId: number, cls: string): HTMLElement {
    const url = safeImg(this.avatars[userId] ?? null);
    return url ? h('img', { class: cls, src: url, alt: '', loading: 'lazy', referrerpolicy: 'no-referrer' }) : h('div', { class: `${cls} st-avatar-ph`, 'aria-hidden': 'true' });
  }

  // ---------- detalhe ----------
  private renderDetail(): void {
    const { detail } = this.els;
    clear(detail);
    const tr = this.tr;
    if (this.selected === null) {
      detail.appendChild(h('div', { class: 'st-empty' }, this.listLoading ? tr('loading') : tr('selectTrade')));
      return;
    }
    const row = this.rows.find((r) => r.summary.id === this.selected);
    const ev = this.detailCache.get(this.selected) ?? row?.ev;
    if (!ev) {
      detail.appendChild(h('div', { class: row?.error ? 'st-msg st-msg-error' : 'st-empty' }, row?.error ?? tr('loading')));
      return;
    }
    detail.appendChild(this.buildDetail(ev));
  }

  private buildDetail(ev: EvaluatedTrade): HTMLElement {
    const tr = this.tr;
    const lang = this.settings.language;
    const s = this.settings.tradePage;
    const { trade, evaluation: e } = ev;
    if (ev.partnerAvatar) this.avatars[trade.partner.id] = ev.partnerAvatar;
    const profile = trade.partner.id > 0 && ev.source === 'live' ? `https://www.roblox.com/users/${trade.partner.id}/profile` : null;
    const past = this.tab === 'completed' || this.tab === 'inactive';

    const head = h(
      'h2',
      { class: 'st-detail-title' },
      `${tr('tradeWith')} ${trade.partner.displayName} `,
      h('span', { class: 'st-handle' }, `@${trade.partner.name}`),
      profile ? h('a', { class: 'st-ext', href: profile, target: '_blank', rel: 'noopener noreferrer', title: tr('profile') }, '↗') : null,
    );

    const pills = s.showValues
      ? h('div', { class: 'st-pills' }, this.pill('RAP', e.rapDiff), this.pill(`Value${e.usesRapEstimate ? '*' : ''}`, e.estimateDiff))
      : null;

    const notes: HTMLElement[] = [];
    if (e.incomplete) notes.push(h('div', { class: 'st-note st-note-warn' }, '⚠ ', tr('incomplete')));
    if (e.usesRapEstimate) notes.push(h('div', { class: 'st-note' }, '* ', tr('estimated')));
    if (!trade.perspectiveCertain) notes.push(h('div', { class: 'st-note st-note-warn' }, '⚠ ', tr('perspectiveUnsure')));

    const src = ev.values.provider ? tr('sourceLine', { provider: ev.values.provider }) : tr('sourceLineNone');
    const upd = formatDateTime(ev.values.updatedAt, lang);

    return h(
      'div',
      { class: 'st-detail-inner' },
      head,
      this.section(tr(past ? 'itemsGave' : 'itemsGive'), trade.give.items, e.give, 'give'),
      pills,
      this.section(tr(past ? 'itemsReceived' : 'itemsReceive'), trade.receive.items, e.receive, 'receive'),
      ...notes,
      h('div', { class: 'st-source' }, src, upd ? ` · ${tr('updatedAt')} ${upd}` : ''),
    );
  }

  private pill(label: string, d: Diff): HTMLElement {
    const lang = this.settings.language;
    const cls = d.abs > 0 ? 'st-win' : d.abs < 0 ? 'st-loss' : 'st-even';
    const arrow = d.abs > 0 ? '▲' : d.abs < 0 ? '▼' : '=';
    return h('div', { class: `st-pill ${cls}` }, h('span', { class: 'st-arrow' }, arrow), `${formatDiff(d, lang, this.settings.tradePage.showPercent)} ${label}`);
  }

  private section(title: string, items: EnrichedItem[], totals: SideTotals, side: 'give' | 'receive'): HTMLElement {
    const tr = this.tr;
    const lang = this.settings.language;
    const s = this.settings.tradePage;
    const cards = items.map((i) => this.card(i));
    if (totals.robux > 0) {
      cards.push(
        h(
          'div',
          { class: 'st-card' },
          h('div', { class: 'st-thumb st-thumb-robux' }, 'R$'),
          h('div', { class: 'st-name' }, `${formatNumber(totals.robux, lang)} ${tr('robux')}`),
          side === 'receive' ? h('div', { class: 'st-line st-dim' }, `${formatNumber(totals.robuxCounted, lang)} ${tr('robuxNet')}`) : null,
        ),
      );
    }
    const totalsBox = s.showValues
      ? h(
          'div',
          { class: 'st-totals' },
          h('span', { class: 'st-totals-label' }, `${tr('totalValue')}:`),
          h(
            'div',
            { class: 'st-totals-nums' },
            h('div', null, h('span', { class: 'st-ico st-ico-rap', 'aria-label': 'RAP' }), formatNumber(totals.rap + totals.robuxCounted, lang), totals.rapMissing ? h('span', { class: 'st-warn-dot', title: tr('incomplete') }, '*') : null),
            h('div', null, h('span', { class: 'st-ico st-ico-val', 'aria-label': 'Value' }), formatNumber(totals.estimate + totals.robuxCounted, lang), totals.valueMissing ? h('span', { class: 'st-warn-dot', title: tr('estimated') }, '*') : null),
          ),
        )
      : null;
    return h('section', { class: 'st-side' }, h('h3', null, title), h('div', { class: 'st-grid' }, ...cards), totalsBox);
  }

  private card(i: EnrichedItem): HTMLElement {
    const tr = this.tr;
    const lang = this.settings.language;
    const s = this.settings.tradePage;
    const img = safeImg(i.thumbnail);
    const tags = s.showTags && (i.rare || i.projected)
      ? h(
          'div',
          { class: 'st-tags' },
          i.rare ? h('span', { class: 'st-tag st-tag-rare', title: tr('rare') }, 'RARE') : null,
          i.projected ? h('span', { class: 'st-tag st-tag-proj', title: tr('proj') }, 'PROJ') : null,
        )
      : null;
    const robloxLink = safeHref(i.links.roblox);
    const tpLink = safeHref(i.links.thirdParty);
    const name = robloxLink
      ? h('a', { class: 'st-name', href: robloxLink, target: '_blank', rel: 'noopener noreferrer', title: i.name }, i.name)
      : h('div', { class: 'st-name', title: i.name }, i.name);
    return h(
      'div',
      { class: 'st-card' },
      h(
        'div',
        { class: 'st-thumb' },
        img ? h('img', { src: img, alt: '', loading: 'lazy', referrerpolicy: 'no-referrer' }) : h('div', { class: 'st-thumb-ph', 'aria-hidden': 'true' }),
        tags,
        i.serial !== null ? h('span', { class: 'st-serial' }, `#${i.serial}`) : null,
      ),
      name,
      s.showValues
        ? h('div', { class: 'st-line st-line-rap' }, h('span', { class: 'st-ico st-ico-rap', 'aria-label': 'RAP' }), i.rap !== null ? formatNumber(i.rap, lang) : '—')
        : null,
      s.showValues
        ? h(
            'div',
            { class: 'st-line st-line-val' },
            h('span', { class: 'st-ico st-ico-val', 'aria-label': 'Value' }),
            i.value !== null ? formatNumber(i.value, lang) : h('span', { class: 'st-dim' }, tr('noValue')),
            tpLink ? h('a', { class: 'st-ext', href: tpLink, target: '_blank', rel: 'noopener noreferrer', title: tr('viewOnProvider', { provider: i.valueSource ?? "Rolimon's" }) }, '↗') : null,
          )
        : null,
    );
  }
}
