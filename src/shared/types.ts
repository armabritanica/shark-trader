/** Abas de trades suportadas (nomes internos). */
export type TradeTab = 'inbound' | 'outbound' | 'completed' | 'inactive';

export const TRADE_TABS: readonly TradeTab[] = ['inbound', 'outbound', 'completed', 'inactive'];

/** Nome do tipo de status esperado pela API legada de listagem do Roblox. */
export const TAB_API_NAME: Record<TradeTab, string> = {
  inbound: 'Inbound',
  outbound: 'Outbound',
  completed: 'Completed',
  inactive: 'Inactive',
};

export function isTradeTab(x: unknown): x is TradeTab {
  return typeof x === 'string' && (TRADE_TABS as readonly string[]).includes(x);
}

export interface RobloxUser {
  id: number;
  name: string;
  displayName: string;
}

/** Linha da lista de trades (sem itens). */
export interface TradeSummary {
  id: number;
  partner: RobloxUser;
  created: string | null;
  expiration: string | null;
  isActive: boolean;
  status: string;
}

export interface TradeListPage {
  items: TradeSummary[];
  nextCursor: string | null;
}

/** Item de uma oferta, com dados OFICIAIS do Roblox. */
export interface TradeItem {
  /** ID único da cópia (userAssetId ou collectibleItemInstanceId). */
  instanceId: string;
  assetId: number | null;
  name: string;
  serial: number | null;
  /** RAP oficial (recentAveragePrice) enviado pelo Roblox. */
  rap: number | null;
  originalPrice: number | null;
  stock: number | null;
  onHold: boolean;
}

export interface TradeOffer<I = TradeItem> {
  items: I[];
  robux: number;
}

/** Trade normalizada sempre na perspectiva do usuário conectado. */
export interface NormalizedTrade<I = TradeItem> {
  id: number;
  status: string;
  created: string | null;
  partner: RobloxUser;
  /** O que o usuário conectado entrega. */
  give: TradeOffer<I>;
  /** O que o usuário conectado recebe. */
  receive: TradeOffer<I>;
  /** false quando não foi possível confirmar qual lado é o usuário. */
  perspectiveCertain: boolean;
}

export type DemandLevel = 'terrible' | 'low' | 'normal' | 'high' | 'amazing';
export type TrendLevel = 'lowering' | 'unstable' | 'stable' | 'raising' | 'fluctuating';

/** Avaliação de TERCEIROS (ex.: Rolimon's). Nunca é dado oficial do Roblox. */
export interface ThirdPartyValue {
  assetId: number;
  name: string;
  acronym: string | null;
  rap: number | null;
  value: number | null;
  demand: DemandLevel | null;
  trend: TrendLevel | null;
  projected: boolean;
  hyped: boolean;
  rare: boolean;
}

export interface EnrichedItem extends TradeItem {
  thumbnail: string | null;
  /** De onde veio o RAP exibido. */
  rapSource: 'roblox' | 'thirdparty' | null;
  value: number | null;
  valueSource: string | null;
  demand: DemandLevel | null;
  trend: TrendLevel | null;
  rare: boolean;
  projected: boolean;
  hyped: boolean;
  links: { roblox: string | null; thirdParty: string | null };
}

export interface SideTotals {
  itemCount: number;
  /** Soma dos RAPs conhecidos (sem Robux). */
  rap: number;
  rapMissing: number;
  /** Soma dos values definidos (sem Robux). */
  value: number;
  valueMissing: number;
  /** Values + RAP como estimativa para itens sem value (sem Robux). */
  estimate: number;
  /** Robux brutos oferecidos neste lado. */
  robux: number;
  /** Robux contabilizados na perspectiva do usuário (recebido = líquido da taxa). */
  robuxCounted: number;
}

export interface Diff {
  abs: number;
  /** null quando a base é zero e o outro lado não (porcentagem indefinida). */
  pct: number | null;
}

export type Outcome = 'win' | 'loss' | 'even' | 'unknown';
export type CompareBy = 'value' | 'rap';

export interface TradeEvaluation {
  give: SideTotals;
  receive: SideTotals;
  rapDiff: Diff;
  valueDiff: Diff;
  estimateDiff: Diff;
  compareBy: CompareBy;
  outcome: Outcome;
  /** Algum item sem RAP nem value: totais podem estar incompletos. */
  incomplete: boolean;
  /** Algum item sem value usou RAP como estimativa. */
  usesRapEstimate: boolean;
}

export interface EvaluatedTrade {
  trade: NormalizedTrade<EnrichedItem>;
  evaluation: TradeEvaluation;
  partnerAvatar: string | null;
  values: { provider: string | null; updatedAt: number | null };
  source: 'live' | 'demo';
}

export interface StatusInfo {
  auth: 'unknown' | 'ok' | 'logged_out' | 'error';
  user: RobloxUser | null;
  lastPollAt: number | null;
  lastError: string | null;
  cooldownUntil: number | null;
  valuesProvider: string | null;
  valuesUpdatedAt: number | null;
  valuesCount: number;
}

export const EMPTY_STATUS: StatusInfo = {
  auth: 'unknown',
  user: null,
  lastPollAt: null,
  lastError: null,
  cooldownUntil: null,
  valuesProvider: null,
  valuesUpdatedAt: null,
  valuesCount: 0,
};
