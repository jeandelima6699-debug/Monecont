import { describe, expect, it } from 'vitest';
import { distributionPlan, generateInsights } from '../advisor';
import { listPayments } from '../agenda';
import { monthStatus, projectTimeline, simulatePurchase, spendByCategory, upcomingReliefs } from '../budget';
import { bestPurchaseDay, committedLimit, createPlanForPurchase, invoiceDueMonth } from '../cards';
import { computeScore, levelFromXp, newAchievements, weeklyMissions, xpForLevel } from '../gamification';
import { futureValue, goalStatus, projectedCompletion } from '../goals';
import { demoState } from '../state';

const TODAY = '2026-11-27';
let n = 0;
const newId = () => `d${++n}`;
const demo = () => demoState(TODAY, newId);

describe('cartão', () => {
  const card = { id: 'c', name: 'X', limit: 500000, closingDay: 28, dueDay: 5, color: '', paidInvoices: [] };
  it('define a fatura de cada compra', () => {
    expect(invoiceDueMonth(card, '2026-11-20')).toBe('2026-12');
    expect(invoiceDueMonth(card, '2026-11-28')).toBe('2026-12');
    expect(invoiceDueMonth(card, '2026-11-29')).toBe('2027-01');
    const sameMonth = { ...card, closingDay: 3, dueDay: 10 };
    expect(invoiceDueMonth(sameMonth, '2026-11-02')).toBe('2026-11');
    expect(invoiceDueMonth(sameMonth, '2026-11-04')).toBe('2026-12');
  });

  it('melhor dia de compra é o dia seguinte ao fechamento', () => {
    expect(bestPurchaseDay({ closingDay: 20 })).toBe(21);
  });

  it('cria plano para compra parcelada', () => {
    const p = createPlanForPurchase({ id: 'p', card, description: 'TV', categoryId: 'compras', total: 300000, installments: 10, purchaseDate: '2026-11-29' });
    expect(p.firstDueMonth).toBe('2027-01');
    expect(p.installmentAmount).toBe(-30000);
  });

  it('calcula limite comprometido sem contar parcela duas vezes', () => {
    const s = demo();
    const c = committedLimit(s, s.cards[0], TODAY);
    expect(c.used).toBe(c.openInvoices + c.futureInstallments);
    expect(c.ratio).toBeGreaterThan(0);
    expect(c.ratio).toBeLessThan(1);
  });
});

describe('orçamento e linha do tempo', () => {
  it('mês atual: livre para gastar = renda - comprometido - variável gasto', () => {
    const s = demo();
    const st = monthStatus(s, TODAY);
    expect(st.income).toBe(540000);
    expect(st.freeToSpend).toBe(st.variableBudget - st.variableSpent);
    expect(st.daysLeft).toBe(3);
  });

  it('projeta 12 meses e mostra o IPVA de janeiro', () => {
    const s = demo();
    const tl = projectTimeline(s, '2026-11');
    expect(tl).toHaveLength(12);
    const jan = tl.find((m) => m.month === '2027-01')!;
    expect(jan.bills).toBe(112000);
    for (const m of tl) expect(m.balance).toBe(m.income - m.fixed - m.installments - m.bills - m.goals - m.variable);
  });

  it('parcelas terminam e liberam folga', () => {
    const s = demo();
    const reliefs = upcomingReliefs(s, '2026-11');
    const fridge = reliefs.find((r) => r.plan.description === 'Geladeira')!;
    expect(fridge.freeFrom).toBe('2027-04'); // parcela 7 em dez → 10 em mar
    expect(fridge.amount).toBe(28900);
  });

  it('gasto por categoria inclui parcelas', () => {
    const s = demo();
    const dec = spendByCategory(s, '2026-12');
    expect(dec.find((c) => c.category.id === 'compras')!.amount).toBe(28900 + 11245);
  });

  it('simula compra parcelada', () => {
    const s = demo();
    const opts = simulatePurchase(s, { card: s.cards[0], total: 300000, purchaseDate: TODAY, current: '2026-11' });
    const vista = opts.find((o) => o.installments === 1)!;
    const dez = opts.find((o) => o.installments === 10)!;
    expect(vista.installmentAmount).toBe(300000);
    expect(dez.installmentAmount).toBe(30000);
    expect(vista.minBalance).toBeLessThan(dez.minBalance);
  });
});

describe('agenda de contas', () => {
  it('lista fixas, contas e faturas e marca pagas pelo extrato', () => {
    const s = demo();
    const pays = listPayments(s, TODAY);
    const rentNov = pays.find((p) => p.kind === 'fixa' && p.name === 'Aluguel' && p.month === '2026-11')!;
    expect(rentNov.paid).toBe(true);
    const powerNov = pays.find((p) => p.name === 'Conta de luz' && p.month === '2026-11')!;
    expect(powerNov.paid).toBe(false);
    expect(powerNov.dueDate).toBe('2026-11-28');
    expect(pays.some((p) => p.kind === 'fatura' && p.month === '2026-12')).toBe(true);
    // Assinaturas no cartão entram na fatura, não como conta separada.
    expect(pays.some((p) => p.name === 'Netflix')).toBe(false);
  });
});

describe('metas', () => {
  it('prevê conclusão e status', () => {
    const s = demo();
    const reserva = s.goals[0];
    expect(projectedCompletion(reserva, '2026-11')).toBe('2028-09');
    expect(goalStatus(reserva, '2026-11')).toBe('no_ritmo');
    expect(goalStatus(s.goals[1], '2026-11')).toBe('atrasada');
  });

  it('juros compostos', () => {
    const v = futureValue(54000, 10, 0.1);
    expect(v).toBeGreaterThan(54000 * 120);
    expect(Math.round(v / 100000)).toBe(108); // ≈ R$ 108 mil
  });
});

describe('gamificação', () => {
  it('níveis', () => {
    expect(xpForLevel(7)).toBe(2100);
    expect(levelFromXp(2340).level).toBe(7);
    expect(levelFromXp(0).level).toBe(1);
  });

  it('índice entre 0 e 1000 com componentes', () => {
    const sc = computeScore(demo(), TODAY);
    expect(sc.total).toBeGreaterThan(0);
    expect(sc.total).toBeLessThanOrEqual(1000);
    expect(sc.components.reduce((a, c) => a + c.max, 0)).toBe(1000);
  });

  it('missões e conquistas', () => {
    const s = demo();
    const ms = weeklyMissions(s, TODAY);
    expect(ms.length).toBeGreaterThan(0);
    expect(ms.length).toBeLessThanOrEqual(3);
    const ach = newAchievements(s, TODAY).map((a) => a.id);
    expect(ach).toContain('primeira_meta');
    expect(ach).toContain('reserva_1_mes');
  });
});

describe('consultor', () => {
  it('gera conselhos ordenados por prioridade', () => {
    const s = demo();
    const ins = generateInsights(s, TODAY);
    expect(ins.length).toBeGreaterThan(0);
    const order = { alta: 0, media: 1, baixa: 2, positiva: 3 };
    for (let i = 1; i < ins.length; i++) expect(order[ins[i - 1].severity]).toBeLessThanOrEqual(order[ins[i].severity]);
    expect(ins.some((i) => i.id === 'assinaturas')).toBe(true);
    expect(ins.some((i) => i.id.startsWith('ritmo-delivery'))).toBe(true);
  });

  it('plano de distribuição fecha exatamente a renda', () => {
    const s = demo();
    const plan = distributionPlan(s, '2026-11');
    expect(plan.reduce((a, i) => a + i.amount, 0)).toBe(540000);
    expect(plan.reduce((a, i) => a + i.share, 0)).toBeCloseTo(1, 5);
  });
});
