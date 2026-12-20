import { describe, expect, it } from 'vitest';
import { parseRolimonsItemDetails } from '../src/providers/rolimons';
import { enrichItem, NO_VALUES, type ValueLookup } from '../src/core/enrich';

const sample = {
  success: true,
  item_count: 4,
  items: {
    '1028606': ['Red Baseball Cap', '', 1200, -1, 1200, -1, -1, -1, -1, -1],
    '1365767': ['Valkyrie Helm', 'VH', 40000, 42000, 42000, 3, 2, -1, -1, -1],
    '2222': ['Proj Hat', '', 9000, 5000, 5000, 1, 3, 1, 1, -1],
    '3333': ['Rare Thing', 'RT', 80000, 120000, 120000, 4, 4, -1, -1, 1],
    'bad': ['x'],
  },
};

describe('parser da Rolimon\'s', () => {
  const map = parseRolimonsItemDetails(sample);

  it('lê nome, acrônimo, RAP e value', () => {
    const v = map.get(1365767)!;
    expect(v.name).toBe('Valkyrie Helm');
    expect(v.acronym).toBe('VH');
    expect(v.rap).toBe(40000);
    expect(v.value).toBe(42000);
    expect(v.demand).toBe('high');
    expect(v.trend).toBe('stable');
  });

  it('value -1 vira null (Sem value); não usa default_value como se fosse value', () => {
    const v = map.get(1028606)!;
    expect(v.value).toBeNull();
    expect(v.demand).toBeNull();
    expect(v.trend).toBeNull();
    expect(v.acronym).toBeNull();
  });

  it('tags Proj, Hyped e Rare só quando a fonte marca 1', () => {
    expect(map.get(2222)!.projected).toBe(true);
    expect(map.get(2222)!.hyped).toBe(true);
    expect(map.get(2222)!.rare).toBe(false);
    expect(map.get(3333)!.rare).toBe(true);
    expect(map.get(3333)!.projected).toBe(false);
    expect(map.get(1365767)!.rare).toBe(false);
  });

  it('ignora chaves inválidas', () => {
    expect(map.size).toBe(4);
  });

  it('rejeita resposta sem success', () => {
    expect(() => parseRolimonsItemDetails({ success: false })).toThrow();
    expect(() => parseRolimonsItemDetails(null)).toThrow();
  });
});

describe('enriquecimento oficial x terceiros', () => {
  const map = parseRolimonsItemDetails(sample);
  const lookup: ValueLookup = {
    providerLabel: "Rolimon's",
    updatedAt: 1,
    get: (id) => map.get(id),
    itemUrl: (id) => `https://www.rolimons.com/item/${id}`,
  };
  const base = { instanceId: 'u1', name: 'x', serial: null, originalPrice: null, stock: null, onHold: false };

  it('RAP oficial do Roblox tem prioridade sobre o RAP de terceiros', () => {
    const e = enrichItem({ ...base, assetId: 1365767, rap: 39000 }, lookup, new Map());
    expect(e.rap).toBe(39000);
    expect(e.rapSource).toBe('roblox');
    expect(e.value).toBe(42000);
    expect(e.valueSource).toBe("Rolimon's");
  });

  it('usa RAP de terceiros só se o oficial faltar, marcando a origem', () => {
    const e = enrichItem({ ...base, assetId: 1365767, rap: null }, lookup, new Map());
    expect(e.rap).toBe(40000);
    expect(e.rapSource).toBe('thirdparty');
  });

  it('item desconhecido: sem value e sem tags inventadas', () => {
    const e = enrichItem({ ...base, assetId: 999, rap: 10 }, lookup, new Map());
    expect(e.value).toBeNull();
    expect(e.rare).toBe(false);
    expect(e.projected).toBe(false);
    expect(e.demand).toBeNull();
  });

  it('sem provedor: nenhum dado de terceiros', () => {
    const e = enrichItem({ ...base, assetId: 1365767, rap: 1 }, NO_VALUES, new Map());
    expect(e.value).toBeNull();
    expect(e.links.thirdParty).toBeNull();
    expect(e.links.roblox).toBe('https://www.roblox.com/catalog/1365767/');
  });
});
