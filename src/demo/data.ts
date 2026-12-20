/**
 * DADOS FICTÍCIOS para o modo demonstração e para os testes.
 * Nomes, IDs e valores são inventados e marcados como "Demo"; não representam itens reais.
 */
import type { RobloxUser, ThirdPartyValue, TradeSummary, TradeTab } from '../shared/types';

export const DEMO_ME: RobloxUser = { id: 1, name: 'voce_demo', displayName: 'Você (demo)' };

const ago = (min: number) => new Date(Date.now() - min * 60_000).toISOString();
const user = (id: number, name: string, displayName = name): RobloxUser => ({ id, name, displayName });

const v = (
  assetId: number,
  name: string,
  rap: number | null,
  value: number | null,
  extra: Partial<ThirdPartyValue> = {},
): ThirdPartyValue => ({
  assetId,
  name,
  acronym: null,
  rap,
  value,
  demand: 'normal',
  trend: 'stable',
  projected: false,
  hyped: false,
  rare: false,
  ...extra,
});

export const DEMO_VALUES = new Map<number, ThirdPartyValue>(
  [
    v(900001, 'Coroa Glacial (Demo)', 54697, 60000, { demand: 'high' }),
    v(900002, 'Fone Dourado (Demo)', 5859, 7000),
    v(900003, 'Alpaca do Cofre (Demo)', 45228, 48000, { demand: 'high', trend: 'raising' }),
    v(900004, 'Espada Abissal (Demo)', 120000, 110000, { demand: 'amazing', rare: true }),
    v(900005, 'Chapéu Projetado (Demo)', 30000, null, { projected: true, demand: null, trend: 'unstable' }),
    v(900006, 'Máscara Sombria (Demo)', 8000, 9500, { demand: 'low', trend: 'raising', rare: true }),
    v(900008, 'Asa de Cristal (Demo)', 15000, 15000),
  ].map((x) => [x.assetId, x]),
);

// Itens no formato v2 (TradableItemInstance)
const v2item = (instance: string, assetId: number, name: string, rap: number | null, serial: number | null = null) => ({
  collectibleItemInstanceId: instance,
  itemTarget: { itemType: 'Asset', targetId: String(assetId) },
  itemName: name,
  serialNumber: serial,
  originalPrice: null,
  recentAveragePrice: rap,
  assetStock: null,
  isOnHold: false,
});
// Itens no formato v1 (UserAssetResponse)
const v1item = (uaid: number, assetId: number, name: string, rap: number | null, serial: number | null = null) => ({
  id: uaid,
  serialNumber: serial,
  assetId,
  name,
  recentAveragePrice: rap,
  originalPrice: null,
  assetStock: null,
  membershipType: 'None',
});

export interface DemoTrade {
  summary: TradeSummary;
  detail: unknown;
}

const sum = (id: number, partner: RobloxUser, min: number, status: string, isActive: boolean): TradeSummary => ({
  id,
  partner,
  created: ago(min),
  expiration: null,
  isActive,
  status,
});

const tubarao = user(201, 'tubarao_azul', 'TubarãoAzul');
const orca = user(202, 'orca_rapida', 'OrcaRápida');
const baleia = user(203, 'baleia_feliz', 'BaleiaFeliz');
const peixe = user(204, 'peixe_lua', 'PeixeLua');
const moreia = user(205, 'moreia_x', 'Moreia');
const raia = user(206, 'raia_demo', 'Raia');

export const DEMO_TRADES: Record<TradeTab, DemoTrade[]> = {
  inbound: [
    {
      // Ganho: dou 55.000 de value, recebo 60.000 => +5.000 (+9,1%)
      summary: sum(5001, tubarao, 25, 'Open', true),
      detail: {
        tradeId: 5001,
        status: 'Open',
        participantAOffer: {
          user: DEMO_ME,
          robux: 0,
          items: [v2item('i-a1', 900002, 'Fone Dourado (Demo)', 5859, 179381), v2item('i-a2', 900003, 'Alpaca do Cofre (Demo)', 45228, 2884)],
        },
        participantBOffer: { user: tubarao, robux: 0, items: [v2item('i-b1', 900001, 'Coroa Glacial (Demo)', 54697)] },
      },
    },
    {
      // Perda, formato v1, item sem value (usa RAP) e Robux recebidos (taxa de 30%)
      summary: sum(5002, orca, 180, 'Open', true),
      detail: {
        id: 5002,
        status: 'Open',
        offers: [
          { user: DEMO_ME, robux: 0, userAssets: [v1item(7001, 900004, 'Espada Abissal (Demo)', 120000, 12)] },
          {
            user: orca,
            robux: 10000,
            userAssets: [v1item(7002, 900005, 'Chapéu Projetado (Demo)', 30000), v1item(7003, 900006, 'Máscara Sombria (Demo)', 8000)],
          },
        ],
      },
    },
    {
      // Empate; o usuário é o participante B (testa a troca de perspectiva)
      summary: sum(5003, baleia, 60 * 30, 'Open', true),
      detail: {
        tradeId: 5003,
        status: 'Open',
        participantAOffer: { user: baleia, robux: 0, items: [v2item('i-c1', 900008, 'Asa de Cristal (Demo)', 15000, 44)] },
        participantBOffer: { user: DEMO_ME, robux: 0, items: [v2item('i-c2', 900008, 'Asa de Cristal (Demo)', 15000, 91)] },
      },
    },
  ],
  outbound: [
    {
      // Duas cópias do mesmo asset (ambas contam) + Robux oferecido
      summary: sum(5101, peixe, 60 * 5, 'Open', true),
      detail: {
        tradeId: 5101,
        status: 'Open',
        participantAOffer: {
          user: DEMO_ME,
          robux: 1000,
          items: [v2item('i-d1', 900006, 'Máscara Sombria (Demo)', 8000, 3), v2item('i-d2', 900006, 'Máscara Sombria (Demo)', 8000, 4)],
        },
        participantBOffer: { user: peixe, robux: 0, items: [v2item('i-d3', 900001, 'Coroa Glacial (Demo)', 54697)] },
      },
    },
  ],
  completed: [
    {
      // Dados incompletos: item sem RAP e sem value
      summary: sum(5201, moreia, 60 * 24, 'Completed', false),
      detail: {
        tradeId: 5201,
        status: 'Completed',
        participantAOffer: { user: DEMO_ME, robux: 0, items: [v2item('i-e1', 900007, 'Item Misterioso (Demo)', null)] },
        participantBOffer: { user: moreia, robux: 0, items: [v2item('i-e2', 900008, 'Asa de Cristal (Demo)', 15000)] },
      },
    },
    {
      // Só Robux do outro lado: 50.000 brutos => 35.000 líquidos
      summary: sum(5202, raia, 60 * 24 * 6, 'Completed', false),
      detail: {
        tradeId: 5202,
        status: 'Completed',
        participantAOffer: { user: DEMO_ME, robux: 0, items: [v2item('i-f1', 900003, 'Alpaca do Cofre (Demo)', 45228)] },
        participantBOffer: { user: raia, robux: 50000, items: [] },
      },
    },
  ],
  inactive: [
    {
      summary: sum(5301, orca, 60 * 24 * 12, 'Declined', false),
      detail: {
        tradeId: 5301,
        status: 'Declined',
        participantAOffer: { user: DEMO_ME, robux: 0, items: [v2item('i-g1', 900001, 'Coroa Glacial (Demo)', 54697)] },
        participantBOffer: { user: orca, robux: 0, items: [v2item('i-g2', 900004, 'Espada Abissal (Demo)', 120000)] },
      },
    },
  ],
};
