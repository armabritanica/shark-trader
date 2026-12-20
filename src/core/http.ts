export type ErrorKind =
  | 'unauthorized'
  | 'forbidden'
  | 'rate_limited'
  | 'not_found'
  | 'server'
  | 'network'
  | 'bad_response'
  | 'invalid_request';

export class HttpError extends Error {
  constructor(
    public readonly kind: ErrorKind,
    message: string,
    public readonly status: number | null = null,
    public readonly retryAfterMs: number | null = null,
  ) {
    super(message);
    this.name = 'HttpError';
  }
}

export function classifyStatus(status: number): ErrorKind {
  if (status === 401) return 'unauthorized';
  if (status === 403) return 'forbidden';
  if (status === 404) return 'not_found';
  if (status === 429) return 'rate_limited';
  if (status >= 500) return 'server';
  return 'bad_response';
}

export function isRetryable(kind: ErrorKind): boolean {
  return kind === 'rate_limited' || kind === 'server' || kind === 'network';
}

/** Espera exponencial com jitter de ±25%, limitada a maxMs. */
export function backoffDelay(attempt: number, baseMs: number, maxMs: number, random: () => number = Math.random): number {
  const raw = Math.min(maxMs, baseMs * 2 ** attempt);
  return Math.round(raw * (0.75 + 0.5 * random()));
}

export function parseRetryAfter(header: string | null, now: number = Date.now()): number | null {
  if (!header) return null;
  const secs = Number(header);
  if (Number.isFinite(secs) && secs >= 0) return secs * 1000;
  const date = Date.parse(header);
  if (!Number.isNaN(date)) return Math.max(0, date - now);
  return null;
}

export type FetchFn = (url: string, init?: RequestInit) => Promise<Response>;

export interface RetryOptions {
  retries: number;
  baseDelayMs: number;
  maxDelayMs: number;
  sleep?: (ms: number) => Promise<void>;
  random?: () => number;
}

export const DEFAULT_RETRY: RetryOptions = { retries: 2, baseDelayMs: 800, maxDelayMs: 30_000 };

const defaultSleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/**
 * GET JSON com tentativas limitadas. Só repete em rede/429/5xx.
 * 401/403/404 falham imediatamente (não adianta insistir e não tentamos contornar bloqueios).
 */
export async function fetchJson<T = unknown>(
  fetchFn: FetchFn,
  url: string,
  init: RequestInit = {},
  opts: RetryOptions = DEFAULT_RETRY,
): Promise<T> {
  const sleep = opts.sleep ?? defaultSleep;
  let lastErr: HttpError | null = null;
  for (let attempt = 0; attempt <= opts.retries; attempt++) {
    try {
      let res: Response;
      try {
        res = await fetchFn(url, init);
      } catch (e) {
        throw new HttpError('network', e instanceof Error ? e.message : 'network error');
      }
      if (!res.ok) {
        const retryAfter = parseRetryAfter(res.headers.get('retry-after'));
        throw new HttpError(classifyStatus(res.status), `HTTP ${res.status}`, res.status, retryAfter);
      }
      try {
        return (await res.json()) as T;
      } catch {
        throw new HttpError('bad_response', 'invalid JSON', res.status);
      }
    } catch (e) {
      const err = e instanceof HttpError ? e : new HttpError('network', String(e));
      lastErr = err;
      if (!isRetryable(err.kind) || attempt === opts.retries) throw err;
      const wait = Math.min(
        opts.maxDelayMs,
        Math.max(err.retryAfterMs ?? 0, backoffDelay(attempt, opts.baseDelayMs, opts.maxDelayMs, opts.random)),
      );
      await sleep(wait);
    }
  }
  throw lastErr ?? new HttpError('network', 'unreachable');
}

/** Fila serial com intervalo mínimo entre requisições (por host). */
export class RateLimiter {
  private chain: Promise<unknown> = Promise.resolve();
  private last = Number.NEGATIVE_INFINITY;
  constructor(
    private readonly minIntervalMs: number,
    private readonly now: () => number = Date.now,
    private readonly sleep: (ms: number) => Promise<void> = defaultSleep,
  ) {}

  schedule<T>(fn: () => Promise<T>): Promise<T> {
    const run = async () => {
      const wait = this.last + this.minIntervalMs - this.now();
      if (wait > 0) await this.sleep(wait);
      this.last = this.now();
      return fn();
    };
    const p = this.chain.then(run, run);
    this.chain = p.catch(() => undefined);
    return p;
  }
}

/** Disjuntor: após 429 persistente, para de chamar a API até o fim do cooldown. */
export class Cooldown {
  private until = 0;
  constructor(private readonly now: () => number = Date.now) {}
  trip(ms: number): void {
    this.until = Math.max(this.until, this.now() + ms);
  }
  get activeUntil(): number | null {
    return this.until > this.now() ? this.until : null;
  }
  check(): void {
    const u = this.activeUntil;
    if (u) throw new HttpError('rate_limited', 'cooldown active', 429, u - this.now());
  }
}
