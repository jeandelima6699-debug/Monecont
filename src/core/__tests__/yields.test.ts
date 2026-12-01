import { describe, expect, it } from 'vitest';

import { compareReserve, FALLBACK_RATES, netYearRate, parseSgs, poupancaYear } from '../yields';

const r = FALLBACK_RATES; // CDI 13,65%, Selic 13,75%, TR 0,169%

describe('Reserva x CDI', () => {
  it('poupança com Selic acima de 8,5%: 0,5% ao mês + TR', () => {
    expect(poupancaYear(r)).toBeCloseTo(Math.pow(1.00669, 12) - 1, 6);
    expect(poupancaYear(r)).toBeCloseTo(0.0834, 3);
  });

  it('poupança com Selic baixa: 70% da Selic + TR', () => {
    expect(poupancaYear({ selicYear: 6, trMonth: 0 })).toBeCloseTo(0.042, 3);
  });

  it('100% do CDI já desconta 15% de IR; isento não desconta', () => {
    expect(netYearRate('cdi', r, 100)).toBeCloseTo(0.116, 3);
    expect(netYearRate('isento', r, 90)).toBeCloseTo(0.12285, 4);
    expect(netYearRate('conta', r)).toBe(0);
  });

  it('R$ 10 mil na poupança deixam cerca de R$ 327 por ano na mesa', () => {
    const c = compareReserve(1000000, { where: 'poupanca' }, r);
    expect(c.current.gainYear).toBe(83301);
    // A melhor para reserva precisa de saque rápido: o isento (com carência) não entra.
    expect(c.best.where).toBe('cdi');
    expect(c.missedYear).toBe(116025 - 83301);
    expect(c.missedMonth).toBeGreaterThan(0);
  });

  it('quem já está no melhor lugar não perde nada', () => {
    const c = compareReserve(1000000, { where: 'isento', pctCdi: 95 }, r);
    expect(c.best.where).toBe('isento');
    expect(c.missedYear).toBe(0);
  });

  it('lê a resposta do Banco Central', () => {
    expect(parseSgs([{ data: '01/12/2026', valor: '13.65' }])).toEqual({ date: '2026-12-01', value: 13.65 });
    expect(parseSgs([])).toBeNull();
    expect(parseSgs({ erro: 1 })).toBeNull();
  });
});
