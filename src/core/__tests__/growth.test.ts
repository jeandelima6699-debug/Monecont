import { describe, expect, it } from 'vitest';

import type { Goal } from '../types';
import { addMonthsISO, goalLots, irRegressive, projectGoal, projectGrowth, type Rates } from '../yields';

const rates: Rates = { cdiYear: 13.65, selicYear: 13.75, trMonth: 0.169, date: '2026-12-01', live: false };

const goal = (extra: Partial<Goal> = {}): Goal => ({
  id: 'g',
  name: 'Notebook',
  kind: 'compra',
  target: 500000,
  saved: 100000,
  monthlyContribution: 0,
  createdAt: '2026-12-04',
  contributions: [{ date: '2026-12-04', amount: 100000 }],
  reserveWhere: 'cdi',
  reservePctCdi: 115,
  ...extra,
});

describe('quanto a meta vai render', () => {
  it('R$ 1.000 a 115% do CDI por 5 meses: juros compostos e IR de 22,5% (menos de 180 dias)', () => {
    const p = projectGoal(goal(), rates, '2026-12-04', 5)!;
    const monthly = Math.pow(1 + 0.1365 * 1.15, 1 / 12) - 1;
    const gross = Math.round(100000 * (Math.pow(1 + monthly, 5) - 1));
    expect(p.date).toBe('2027-05-04');
    expect(p.invested).toBe(100000);
    expect(p.grossGain).toBe(gross);
    expect(p.tax).toBe(Math.round(gross * 0.225));
    expect(p.total).toBe(100000 + gross - Math.round(gross * 0.225));
    // Ordem de grandeza: uns R$ 48 líquidos.
    expect(p.netGain).toBeGreaterThan(4500);
    expect(p.netGain).toBeLessThan(5200);
  });

  it('isento de IR (LCI/LCA) não desconta imposto', () => {
    const p = projectGoal(goal({ reserveWhere: 'isento', reservePctCdi: 90 }), rates, '2026-12-04', 12)!;
    expect(p.tax).toBe(0);
    expect(p.netGain).toBe(p.grossGain);
  });

  it('parado na conta não rende', () => {
    const p = projectGoal(goal({ reserveWhere: 'conta' }), rates, '2026-12-04', 12)!;
    expect(p.netGain).toBe(0);
    expect(p.total).toBe(100000);
  });

  it('aportes mensais entram todo mês e rendem só a partir de quando entram', () => {
    const p = projectGoal(goal({ saved: 0, contributions: [], monthlyContribution: 50000 }), rates, '2026-12-04', 3)!;
    expect(p.invested).toBe(150000);
    // O último aporte entra no último dia: só os dois primeiros rendem.
    expect(p.grossGain).toBeGreaterThan(0);
    const one = projectGrowth({ lots: [], monthly: 50000, where: 'cdi', pctCdi: 115, rates, from: '2026-12-04', months: 1 });
    expect(one.grossGain).toBe(0);
  });

  it('o aporte mensal para quando a meta já está completa', () => {
    const p = projectGoal(goal({ saved: 500000, contributions: [], monthlyContribution: 50000 }), rates, '2026-12-04', 6)!;
    expect(p.invested).toBe(500000);
  });

  it('IR regressivo pelo tempo de cada aplicação', () => {
    expect(irRegressive(150)).toBe(0.225);
    expect(irRegressive(181)).toBe(0.2);
    expect(irRegressive(400)).toBe(0.175);
    expect(irRegressive(800)).toBe(0.15);
  });

  it('dinheiro guardado há mais tempo paga menos IR', () => {
    const novo = projectGoal(goal(), rates, '2026-12-04', 6)!;
    const antigo = projectGoal(goal({ createdAt: '2025-06-01', contributions: [] }), rates, '2026-12-04', 6)!;
    expect(antigo.grossGain).toBe(novo.grossGain);
    expect(antigo.tax).toBeLessThan(novo.tax);
  });

  it('as aplicações saem do cadastro e dos aportes; resgates tiram das mais antigas', () => {
    const lots = goalLots({
      saved: 150000,
      createdAt: '2026-10-01',
      contributions: [
        { date: '2026-11-01', amount: 100000 },
        { date: '2026-11-15', amount: -30000 },
      ],
    });
    expect(lots).toEqual([
      { date: '2026-10-01', amount: 80000 },
      { date: '2026-11-01', amount: 70000 },
    ]);
  });

  it('"Já guardado" zerado à mão e guardado de novo pela conta: rende só o que está na meta', () => {
    // Antes da correção, R$ 1.000 entraram sem sair da conta; a pessoa zera o "Já guardado" e guarda de novo.
    const lots = goalLots({
      saved: 100000,
      createdAt: '2026-11-20',
      contributions: [
        { date: '2026-11-25', amount: 100000 },
        { date: '2026-12-04', amount: 100000 },
      ],
    });
    expect(lots).toEqual([{ date: '2026-12-04', amount: 100000 }]);
    expect(goalLots({ saved: 0, createdAt: '2026-11-20', contributions: [{ date: '2026-11-25', amount: 100000 }] })).toEqual([]);
  });

  it('sem saber onde o dinheiro está, ou meta de dívida, não projeta', () => {
    expect(projectGoal(goal({ reserveWhere: undefined }), rates, '2026-12-04', 5)).toBeNull();
    expect(projectGoal(goal({ kind: 'divida' }), rates, '2026-12-04', 5)).toBeNull();
  });

  it('meses curtos: 31 de janeiro + 1 mês = último dia de fevereiro', () => {
    expect(addMonthsISO('2027-01-31', 1)).toBe('2027-02-28');
  });
});
