import { describe, expect, it } from 'vitest';

import { habitJourney, startingPoint } from '../start';
import { emptyState } from '../state';
import type { FinanceState, Transaction } from '../types';

const tx = (id: string, date: string, amount: number, categoryId = 'mercado'): Transaction => ({
  id,
  date,
  description: id,
  amount,
  categoryId,
  accountId: 'a',
  source: 'manual',
  fingerprint: id,
});

/** Começou no dia 17, com R$ 2.000 na conta. Aluguel dia 5 (já pago antes), internet dia 20, salário dia 5. */
function midMonth(): FinanceState {
  const s = emptyState('2026-11-17');
  return {
    ...s,
    profile: { ...s.profile, onboarded: true, createdAt: '2026-11-17' },
    accounts: [{ id: 'a', name: 'Conta', kind: 'corrente', initialBalance: 200000 }],
    recurrences: [
      { id: 'alu', name: 'Aluguel', kind: 'despesa', amount: -120000, dayOfMonth: 5, categoryId: 'moradia', matchKey: 'ALUGUEL', variable: false, active: true, accountId: 'a', reminderDaysBefore: 2, paidMonths: [] },
      { id: 'net', name: 'Internet', kind: 'despesa', amount: -10000, dayOfMonth: 20, categoryId: 'telefone', matchKey: 'INTERNET', variable: false, active: true, accountId: 'a', reminderDaysBefore: 2, paidMonths: [] },
      { id: 'sal', name: 'Salário', kind: 'receita', amount: 450000, dayOfMonth: 5, categoryId: 'salario', matchKey: 'SALARIO', variable: false, active: true, accountId: 'a', reminderDaysBefore: 0, paidMonths: [] },
    ],
  };
}

describe('ponto de partida no meio do mês', () => {
  it('parte do saldo de hoje e só desconta o que ainda vai vencer', () => {
    const p = startingPoint(midMonth(), '2026-11-17');
    expect(p.active).toBe(true);
    // O aluguel e o salário do dia 5 ficaram antes do início: não entram.
    // Como não entra mais nada em novembro, o dinheiro precisa durar até a véspera do salário (4/12).
    expect(p.untilIncome).toBe(true);
    expect(p.endDate).toBe('2026-12-04');
    expect(p.billsAhead).toBe(10000);
    expect(p.incomeAhead).toBe(0);
    expect(p.free).toBe(190000);
    expect(p.daysLeft).toBe(18);
    expect(p.perDay).toBe(Math.floor(190000 / 18));
  });

  it('quem começa no último dia do mês não ganha "1 dia" para gastar tudo', () => {
    const s = midMonth();
    s.profile.createdAt = '2026-11-30';
    const p = startingPoint(s, '2026-11-30');
    expect(p.endDate).toBe('2026-12-04');
    expect(p.daysLeft).toBe(5);
    // A internet de 20/11 venceu antes do cadastro; o aluguel de 5/12 já é com o salário novo.
    expect(p.billsAhead).toBe(0);
    expect(p.perDay).toBe(40000);
  });

  it('o gasto lançado desce o saldo e o valor por dia se ajusta', () => {
    const s = { ...midMonth(), transactions: [tx('mercado', '2026-11-18', -28000)] };
    const p = startingPoint(s, '2026-11-18');
    expect(p.free).toBe(162000);
    expect(p.spentToday).toBe(28000);
    expect(p.daysLeft).toBe(17);
    // O dia de hoje conta inteiro: o gasto de hoje não encolhe o limite de hoje.
    expect(p.perDay).toBe(Math.floor(190000 / 17));
  });

  it('salário que ainda vai cair entra, a meta do mês sai antes (pague-se primeiro)', () => {
    const s = midMonth();
    s.recurrences = s.recurrences.map((r) => (r.id === 'sal' ? { ...r, dayOfMonth: 25 } : r));
    s.goals = [{ id: 'g', name: 'Reserva', kind: 'reserva', target: 1000000, saved: 0, monthlyContribution: 50000, createdAt: '2026-11-17', contributions: [] }];
    const p = startingPoint(s, '2026-11-17');
    expect(p.untilIncome).toBe(false);
    expect(p.endDate).toBe('2026-11-30');
    expect(p.incomeAhead).toBe(450000);
    expect(p.goalsAhead).toBe(50000);
    expect(p.free).toBe(200000 + 450000 - 10000 - 50000);
  });

  it('quem começou no dia 1 já usa o orçamento completo', () => {
    const s = midMonth();
    s.profile.createdAt = '2026-11-02';
    expect(startingPoint(s, '2026-11-17').active).toBe(false);
  });

  it('segue no mês seguinte até o salário cair, e depois sai de cena', () => {
    expect(startingPoint(midMonth(), '2026-12-03').active).toBe(true);
    expect(startingPoint(midMonth(), '2026-12-05').active).toBe(false);
    const comSalario = midMonth();
    comSalario.recurrences = comSalario.recurrences.map((r) => (r.id === 'sal' ? { ...r, dayOfMonth: 25 } : r));
    expect(startingPoint(comSalario, '2026-12-03').active).toBe(false);
  });

  it('salário que chega antes do dia encerra o ponto de partida', () => {
    const s = { ...midMonth(), transactions: [{ ...tx('sal-dez', '2026-12-03', 450000, 'salario'), recurrenceId: 'sal' }] };
    expect(startingPoint(s, '2026-12-03').active).toBe(false);
  });
});

describe('jornada do hábito', () => {
  it('conta dias com registro sem zerar quando falha um dia', () => {
    const s = {
      ...midMonth(),
      transactions: [tx('a', '2026-11-17', -1000), tx('b', '2026-11-17', -500), tx('c', '2026-11-19', -2000)],
    };
    const j = habitJourney(s, '2026-11-20');
    expect(j.day).toBe(4);
    expect(j.loggedDays).toBe(2);
    expect(j.calendar.map((c) => c.logged)).toEqual([true, false, true, false]);
    expect(j.todayLogged).toBe(false);
    expect(j.next?.days).toBe(3);
  });

  it('termina depois de 30 dias', () => {
    const j = habitJourney(midMonth(), '2026-12-20');
    expect(j.done).toBe(true);
    expect(j.calendar).toHaveLength(30);
  });
});
