import { describe, expect, it } from 'vitest';
import { dedupeItems, diff, evaluateTrade, robuxCounted, sideTotal, sumSide } from '../src/core/calc';

const it_ = (instanceId: string, rap: number | null, value: number | null) => ({ instanceId, rap, value });

describe('soma de RAP e value', () => {
  it('soma RAP e value conhecidos', () => {
    const t = sumSide([it_('a', 5859, 7000), it_('b', 45228, 48000)], 0, 'give');
    expect(t.rap).toBe(51087);
    expect(t.value).toBe(55000);
    expect(t.estimate).toBe(55000);
    expect(t.rapMissing).toBe(0);
    expect(t.valueMissing).toBe(0);
    expect(t.itemCount).toBe(2);
  });

  it('item sem value: "Sem value" (não soma no value) mas entra na estimativa pelo RAP', () => {
    const t = sumSide([it_('a', 30000, null), it_('b', 8000, 9500)], 0, 'receive');
    expect(t.value).toBe(9500);
    expect(t.valueMissing).toBe(1);
    expect(t.estimate).toBe(39500);
  });

  it('valor zero é dado válido, ausente não vira zero silenciosamente', () => {
    const t = sumSide([it_('a', 0, 0), it_('b', null, null)], 0, 'give');
    expect(t.rap).toBe(0);
    expect(t.rapMissing).toBe(1);
    expect(t.valueMissing).toBe(1);
    expect(t.estimate).toBe(0);
  });

  it('ignora números inválidos (negativos, NaN, Infinity)', () => {
    const t = sumSide([it_('a', -5, Number.NaN), it_('b', Number.POSITIVE_INFINITY, 10)], 0, 'give');
    expect(t.rap).toBe(0);
    expect(t.rapMissing).toBe(2);
    expect(t.value).toBe(10);
  });
});

describe('itens duplicados', () => {
  it('remove a MESMA cópia repetida (mesmo instanceId)', () => {
    const items = [it_('x', 100, 100), it_('x', 100, 100), it_('y', 50, 50)];
    expect(dedupeItems(items)).toHaveLength(2);
    expect(sumSide(items, 0, 'give').rap).toBe(150);
  });

  it('mantém duas cópias diferentes do mesmo item', () => {
    const items = [it_('copia-1', 8000, 9500), it_('copia-2', 8000, 9500)];
    expect(sumSide(items, 0, 'give').value).toBe(19000);
  });
});

describe('Robux', () => {
  it('Robux dados contam integralmente; recebidos contam 70% (taxa de 30%)', () => {
    expect(robuxCounted(1000, 'give')).toBe(1000);
    expect(robuxCounted(10000, 'receive')).toBe(7000);
    expect(robuxCounted(333, 'receive')).toBe(233);
  });

  it('inclui Robux no cálculo de ganho', () => {
    const ev = evaluateTrade({ items: [it_('a', 45228, 48000)], robux: 0 }, { items: [], robux: 50000 });
    expect(ev.receive.robuxCounted).toBe(35000);
    expect(ev.estimateDiff.abs).toBe(35000 - 48000);
    expect(ev.outcome).toBe('loss');
  });
});

describe('ganho, perda e porcentagem', () => {
  it('exemplo do enunciado: dou 50.000, recebo 60.000 => +10.000 (+20%)', () => {
    const ev = evaluateTrade({ items: [it_('a', 1, 50000)], robux: 0 }, { items: [it_('b', 1, 60000)], robux: 0 });
    expect(ev.valueDiff.abs).toBe(10000);
    expect(ev.valueDiff.pct).toBeCloseTo(20);
    expect(ev.outcome).toBe('win');
  });

  it('perda', () => {
    const d = diff(60000, 50000);
    expect(d.abs).toBe(-10000);
    expect(d.pct).toBeCloseTo(-16.6667, 3);
  });

  it('empate', () => {
    const ev = evaluateTrade({ items: [it_('a', 15000, 15000)], robux: 0 }, { items: [it_('b', 15000, 15000)], robux: 0 });
    expect(ev.outcome).toBe('even');
    expect(ev.estimateDiff.pct).toBe(0);
  });

  it('porcentagem indefinida quando não dou nada', () => {
    expect(diff(0, 500).pct).toBeNull();
    expect(diff(0, 0).pct).toBe(0);
  });

  it('caso da imagem de referência: +3.610 RAP (+7%) e +5.000 value (+9%)', () => {
    const ev = evaluateTrade(
      { items: [it_('a', 5859, 7000), it_('b', 45228, 48000)], robux: 0 },
      { items: [it_('c', 54697, 60000)], robux: 0 },
    );
    expect(ev.rapDiff.abs).toBe(3610);
    expect(Math.round(ev.rapDiff.pct!)).toBe(7);
    expect(ev.valueDiff.abs).toBe(5000);
    expect(Math.round(ev.valueDiff.pct!)).toBe(9);
  });

  it('critério RAP vs value muda o resultado', () => {
    const give = { items: [it_('a', 100, 200)], robux: 0 };
    const receive = { items: [it_('b', 150, 150)], robux: 0 };
    expect(evaluateTrade(give, receive, 'rap').outcome).toBe('win');
    expect(evaluateTrade(give, receive, 'value').outcome).toBe('loss');
    expect(sideTotal(evaluateTrade(give, receive, 'rap').give, 'rap')).toBe(100);
  });
});

describe('dados ausentes', () => {
  it('marca incompleto quando item não tem RAP nem value', () => {
    const ev = evaluateTrade({ items: [it_('a', null, null)], robux: 0 }, { items: [it_('b', 15000, 15000)], robux: 0 });
    expect(ev.incomplete).toBe(true);
  });

  it('marca uso de RAP como estimativa', () => {
    const ev = evaluateTrade({ items: [it_('a', 100, null)], robux: 0 }, { items: [it_('b', 100, 100)], robux: 0 });
    expect(ev.usesRapEstimate).toBe(true);
    expect(ev.incomplete).toBe(false);
  });

  it('sem nenhum dado => resultado desconhecido (não inventa ganho/perda)', () => {
    const ev = evaluateTrade({ items: [it_('a', null, null)], robux: 0 }, { items: [it_('b', null, null)], robux: 0 });
    expect(ev.outcome).toBe('unknown');
  });
});
