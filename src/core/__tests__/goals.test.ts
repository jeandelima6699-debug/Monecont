import { describe, expect, it } from 'vitest';

import { accountBalance, spendByCategory, totalBalance } from '../budget';
import { contributeToGoal } from '../goals';
import { removeTransaction } from '../remove';
import { startingPoint } from '../start';
import { emptyState } from '../state';
import type { FinanceState, Goal } from '../types';

const goal = (extra: Partial<Goal> = {}): Goal => ({
  id: 'g',
  name: 'Reserva',
  kind: 'reserva',
  target: 1000000,
  saved: 0,
  monthlyContribution: 0,
  createdAt: '2026-11-10',
  contributions: [],
  ...extra,
});

function base(): FinanceState {
  const s = emptyState('2026-11-10');
  return {
    ...s,
    profile: { ...s.profile, onboarded: true, createdAt: '2026-11-10' },
    accounts: [{ id: 'a', name: 'Conta', kind: 'corrente', initialBalance: 500000 }],
    goals: [goal()],
  };
}

describe('guardar dinheiro numa meta', () => {
  it('R$ 1.000 na meta saem do saldo da conta e entram na meta', () => {
    const s = contributeToGoal(base(), 'g', 100000, { date: '2026-12-04', accountId: 'a', txId: 't1' });
    expect(accountBalance(s, 'a')).toBe(400000);
    expect(totalBalance(s)).toBe(400000);
    expect(s.goals[0].saved).toBe(100000);
    expect(s.goals[0].contributions).toEqual([{ date: '2026-12-04', amount: 100000 }]);
    const t = s.transactions[0];
    expect(t).toMatchObject({ amount: -100000, categoryId: 'investimento', goalId: 'g', description: 'Guardado na meta Reserva' });
  });

  it('não conta como gasto (é dinheiro guardado, não consumido)', () => {
    const s = contributeToGoal(base(), 'g', 100000, { date: '2026-12-04', accountId: 'a', txId: 't1' });
    expect(spendByCategory(s, '2026-12')).toEqual([]);
  });

  it('o "livre para gastar" desce o mesmo valor quando a meta não tinha aporte previsto', () => {
    const before = base();
    const after = contributeToGoal(before, 'g', 100000, { date: '2026-12-04', accountId: 'a', txId: 't1' });
    expect(startingPoint(after, '2026-12-04').free).toBe(startingPoint(before, '2026-12-04').free - 100000);
  });

  it('com aporte mensal previsto, guardar não desconta duas vezes', () => {
    const before = { ...base(), goals: [goal({ monthlyContribution: 100000 })] };
    const after = contributeToGoal(before, 'g', 100000, { date: '2026-12-04', accountId: 'a', txId: 't1' });
    // Antes o livre já reservava os R$ 1.000 do mês; depois o dinheiro saiu e a reserva acabou.
    expect(startingPoint(after, '2026-12-04').free).toBe(startingPoint(before, '2026-12-04').free);
  });

  it('resgatar devolve para a conta e não tira mais do que a meta tem', () => {
    const guardado = contributeToGoal(base(), 'g', 100000, { date: '2026-12-04', accountId: 'a', txId: 't1' });
    const s = contributeToGoal(guardado, 'g', -300000, { date: '2026-12-05', accountId: 'a', txId: 't2' });
    expect(s.goals[0].saved).toBe(0);
    expect(accountBalance(s, 'a')).toBe(500000);
    expect(s.transactions[0]).toMatchObject({ amount: 100000, description: 'Resgate da meta Reserva' });
  });

  it('sem conta escolhida, só a meta muda (dinheiro guardado fora das contas)', () => {
    const s = contributeToGoal(base(), 'g', 100000, { date: '2026-12-04', txId: 't1' });
    expect(accountBalance(s, 'a')).toBe(500000);
    expect(s.transactions).toEqual([]);
    expect(s.goals[0].saved).toBe(100000);
  });

  it('apagar o lançamento devolve o dinheiro para a conta e tira da meta', () => {
    const s = contributeToGoal(base(), 'g', 100000, { date: '2026-12-04', accountId: 'a', txId: 't1' });
    const back = removeTransaction(s, 't1');
    expect(accountBalance(back, 'a')).toBe(500000);
    expect(back.goals[0].saved).toBe(0);
    expect(back.goals[0].contributions).toEqual([]);
  });
});
