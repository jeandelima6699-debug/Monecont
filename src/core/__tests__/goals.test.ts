import { describe, expect, it } from 'vitest';

import { accountBalance, monthStatus, projectTimeline, spendByCategory, totalBalance } from '../budget';
import { contributeToGoal, editGoalSaved, repairGoalHistory } from '../goals';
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

  it('zerar o "Já guardado" à mão e guardar de novo pela conta: o livre desce os R$ 1.000', () => {
    // Antes da correção: R$ 1.000 entraram na meta sem sair da conta.
    const antigo = { ...base(), goals: [goal({ saved: 100000, contributions: [{ date: '2026-12-02', amount: 100000 }] })] };
    const zerado = { ...antigo, goals: [editGoalSaved(antigo.goals[0], 0)] };
    expect(zerado.goals[0].contributions).toEqual([]);
    const certo = contributeToGoal(zerado, 'g', 100000, { date: '2026-12-04', accountId: 'a', txId: 't1' });
    expect(accountBalance(certo, 'a')).toBe(400000);
    expect(startingPoint(certo, '2026-12-04').free).toBe(startingPoint(antigo, '2026-12-04').free - 100000);
  });

  it('conserta o histórico de quem já zerou à mão e guardou de novo: some o aporte que não saiu da conta', () => {
    const zeradoAntes = { ...base(), goals: [goal({ saved: 0, contributions: [{ date: '2026-12-02', amount: 100000 }] })] };
    const guardou = contributeToGoal(zeradoAntes, 'g', 100000, { date: '2026-12-04', accountId: 'a', txId: 't1' });
    expect(guardou.goals[0].contributions).toHaveLength(2);
    const ok = repairGoalHistory(guardou);
    expect(ok.goals[0].contributions).toEqual([{ date: '2026-12-04', amount: 100000 }]);
    expect(ok.goals[0].saved).toBe(100000);
    // Com aporte mensal de R$ 2.000, ainda faltam R$ 1.000 no mês (não R$ 0).
    const comAporte = { ...ok, goals: [{ ...ok.goals[0], monthlyContribution: 200000 }] };
    expect(startingPoint(comAporte, '2026-12-04').goalsAhead).toBe(100000);
    // Histórico já certo não muda.
    expect(repairGoalHistory(ok)).toBe(ok);
  });

  it('livre para gastar do mês: guardar R$ 1.000 sem aporte planejado tira R$ 1.000 (1.605 → 605)', () => {
    const s0 = {
      ...base(),
      profile: { ...base().profile, createdAt: '2026-11-01' },
      goals: [goal({ saved: 2000000, target: 5000000 })],
    };
    const before = monthStatus(s0, '2026-12-04').freeToSpend;
    const after = contributeToGoal(s0, 'g', 100000, { date: '2026-12-04', accountId: 'a', txId: 't1' });
    expect(after.goals[0].saved).toBe(2100000);
    expect(monthStatus(after, '2026-12-04').freeToSpend).toBe(before - 100000);
    // A linha do tempo do mês atual concorda.
    expect(projectTimeline(after, '2026-12')[0].balance).toBe(projectTimeline(s0, '2026-12')[0].balance - 100000);
  });

  it('com aporte planejado de R$ 400, guardar R$ 1.000 tira só os R$ 600 que passaram do plano', () => {
    const s0 = { ...base(), goals: [goal({ saved: 2000000, target: 5000000, monthlyContribution: 40000 })] };
    const before = monthStatus(s0, '2026-12-04').freeToSpend;
    const after = contributeToGoal(s0, 'g', 100000, { date: '2026-12-04', accountId: 'a', txId: 't1' });
    expect(monthStatus(after, '2026-12-04').freeToSpend).toBe(before - 60000);
    // Guardar só o planejado não desconta duas vezes.
    const planned = contributeToGoal(s0, 'g', 40000, { date: '2026-12-04', accountId: 'a', txId: 't1' });
    expect(monthStatus(planned, '2026-12-04').freeToSpend).toBe(before);
  });

  it('aportes antigos que não saíram da conta não pesam no livre (o caso dos -1.394)', () => {
    // R$ 20 mil já guardados + dois R$ 1.000 registrados antes de a meta tirar da conta + R$ 1.000 de hoje pela conta.
    const s0 = {
      ...base(),
      goals: [
        goal({
          saved: 2200000,
          target: 5000000,
          contributions: [
            { date: '2026-12-01', amount: 100000 },
            { date: '2026-12-02', amount: 100000 },
          ],
        }),
      ],
    };
    const before = monthStatus(s0, '2026-12-04').freeToSpend;
    const after = contributeToGoal(s0, 'g', 100000, { date: '2026-12-04', accountId: 'a', txId: 't1' });
    expect(monthStatus(after, '2026-12-04').freeToSpend).toBe(before - 100000);
  });

  it('apagar o "Guardado na meta" do extrato volta o livre ao que era, mesmo com aportes antigos na meta', () => {
    const s0 = {
      ...base(),
      goals: [goal({ saved: 2200000, target: 5000000, contributions: [{ date: '2026-12-01', amount: 100000 }, { date: '2026-12-02', amount: 100000 }] })],
    };
    const before = monthStatus(s0, '2026-12-04').freeToSpend;
    const back = removeTransaction(contributeToGoal(s0, 'g', 100000, { date: '2026-12-04', accountId: 'a', txId: 't1' }), 't1');
    expect(monthStatus(back, '2026-12-04').freeToSpend).toBe(before);
    expect(accountBalance(back, 'a')).toBe(500000);
    expect(back.goals[0].saved).toBe(2200000);
  });

  it('guardado fora das contas não tira do livre do mês', () => {
    const s0 = base();
    const fora = contributeToGoal(s0, 'g', 100000, { date: '2026-12-04', txId: 't1' });
    expect(monthStatus(fora, '2026-12-04').freeToSpend).toBe(monthStatus(s0, '2026-12-04').freeToSpend);
  });

  it('aumentar o "Já guardado" à mão não vira aporte do mês', () => {
    const g = editGoalSaved(goal({ saved: 0 }), 50000);
    expect(g.saved).toBe(50000);
    expect(g.contributions).toEqual([]);
  });

  it('apagar o lançamento devolve o dinheiro para a conta e tira da meta', () => {
    const s = contributeToGoal(base(), 'g', 100000, { date: '2026-12-04', accountId: 'a', txId: 't1' });
    const back = removeTransaction(s, 't1');
    expect(accountBalance(back, 'a')).toBe(500000);
    expect(back.goals[0].saved).toBe(0);
    expect(back.goals[0].contributions).toEqual([]);
  });
});
