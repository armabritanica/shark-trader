import type { FetchFn } from '../core/http';
import type { ValueLookup } from '../core/enrich';
import { NO_VALUES } from '../core/enrich';
import type { ValueProvider } from '../providers/types';
import type { ThirdPartyValue } from '../shared/types';

interface Stored {
  fetchedAt: number;
  items: ThirdPartyValue[];
}

/** Cache persistente (chrome.storage.local) + memória da base de values do provedor ativo. */
export class ValuesStore {
  private map = new Map<number, ThirdPartyValue>();
  private fetchedAt: number | null = null;
  private loadedFor: string | null = null;
  private inflight: Promise<void> | null = null;

  constructor(
    private readonly fetchFn: FetchFn,
    private readonly now: () => number = Date.now,
  ) {}

  private key(p: ValueProvider) {
    return `values:${p.id}`;
  }

  async ensureLoaded(provider: ValueProvider | null): Promise<void> {
    if (!provider) {
      this.map.clear();
      this.fetchedAt = null;
      this.loadedFor = null;
      return;
    }
    if (this.loadedFor === provider.id) return;
    const res = await chrome.storage.local.get(this.key(provider));
    const s = res[this.key(provider)] as Stored | undefined;
    this.map = new Map((s?.items ?? []).map((v) => [v.assetId, v]));
    this.fetchedAt = s?.fetchedAt ?? null;
    this.loadedFor = provider.id;
  }

  isStale(provider: ValueProvider): boolean {
    return this.fetchedAt === null || this.now() - this.fetchedAt >= provider.minRefreshMs;
  }

  /** Baixa a base de novo, a não ser que o cache ainda esteja fresco. Chamadas concorrentes compartilham a mesma requisição. */
  async refresh(provider: ValueProvider | null, force = false): Promise<void> {
    await this.ensureLoaded(provider);
    if (!provider) return;
    if (!force && !this.isStale(provider)) return;
    // Mesmo com force, respeita 60 s entre downloads (cache do provedor).
    if (force && this.fetchedAt !== null && this.now() - this.fetchedAt < 60_000) return;
    if (this.inflight) return this.inflight;
    this.inflight = (async () => {
      try {
        const map = await provider.fetchAll(this.fetchFn);
        this.map = map;
        this.fetchedAt = this.now();
        const stored: Stored = { fetchedAt: this.fetchedAt, items: [...map.values()] };
        await chrome.storage.local.set({ [this.key(provider)]: stored });
      } finally {
        this.inflight = null;
      }
    })();
    return this.inflight;
  }

  lookup(provider: ValueProvider | null): ValueLookup {
    if (!provider || this.loadedFor !== provider.id) return NO_VALUES;
    const map = this.map;
    return {
      providerLabel: provider.label,
      updatedAt: this.fetchedAt,
      get: (id) => map.get(id),
      itemUrl: (id) => provider.itemUrl(id),
    };
  }

  get count(): number {
    return this.map.size;
  }

  get updatedAt(): number | null {
    return this.fetchedAt;
  }
}
