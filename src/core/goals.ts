import { averageVariable, fixedExpenses } from './budget';
import { addMonths, monthDiff } from './dates';
import { fingerprintManual } from './import/dedup';
import type { Cents, FinanceState, Goal, ID, ISODate, MonthKey, Transaction } from './types';

/** Custo de vida mensal: despesas fixas + média do variável. */
export function monthlyCostOfLiving(state: FinanceState, current: MonthKey): Cents {
  return fixedExpenses(state) + averageVariable(state, current);
}

/** Reserva de emergência recomendada: 6 meses de custo de vida. */
export function emergencyTarget(state: FinanceState, current: MonthKey, months = 6): Cents {
  return monthlyCostOfLiving(state, current) * months;
}

export function reserveAmount(state: FinanceState): Cents {
  return state.goals.filter((g) => g.kind === 'reserva').reduce((a, g) => a + g.saved, 0);
}

/** Meses de custo de vida cobertos pela reserva. */
export function reserveMonths(state: FinanceState, current: MonthKey): number {
  const cost = monthlyCostOfLiving(state, current);
  return cost > 0 ? reserveAmount(state) / cost : 0;
}

export function goalProgress(g: Goal): number {
  return g.target > 0 ? Math.min(1, g.saved / g.target) : 0;
}

/** Mês previsto para atingir a meta com o aporte atual. */
export function projectedCompletion(g: Goal, current: MonthKey): MonthKey | null {
  const rest = g.target - g.saved;
  if (rest <= 0) return current;
  if (g.monthlyContribution <= 0) return null;
  return addMonths(current, Math.ceil(rest / g.monthlyContribution));
}

/** Aporte mensal necessário para chegar no prazo. */
export function requiredMonthly(g: Goal, current: MonthKey): Cents | null {
  if (!g.deadline) return null;
  const months = Math.max(1, monthDiff(current, g.deadline));
  return Math.max(0, Math.ceil((g.target - g.saved) / months));
}

export type GoalStatus = 'concluida' | 'no_ritmo' | 'atrasada' | 'sem_aporte';

export function goalStatus(g: Goal, current: MonthKey): GoalStatus {
  if (g.saved >= g.target) return 'concluida';
  if (g.monthlyContribution <= 0) return 'sem_aporte';
  const req = requiredMonthly(g, current);
  if (req !== null && g.monthlyContribution < req) return 'atrasada';
  return 'no_ritmo';
}

/**
 * Ordem de ataque às dívidas.
 * Bola de neve: menor saldo primeiro (vitórias rápidas, motivação).
 * Avalanche: maior juros primeiro (paga menos no total).
 */
export function debtOrder(goals: Goal[], strategy: 'bola_de_neve' | 'avalanche'): Goal[] {
  const debts = goals.filter((g) => g.kind === 'divida' && g.saved < g.target);
  return [...debts].sort((a, b) =>
    strategy === 'bola_de_neve'
      ? a.target - a.saved - (b.target - b.saved)
      : (b.interestRate ?? 0) - (a.interestRate ?? 0),
  );
}

/** Juros compostos com aportes mensais. `annualRate` em decimal (0.1 = 10% a.a.). */
export function futureValue(monthly: Cents, years: number, annualRate: number, initial: Cents = 0): Cents {
  const r = Math.pow(1 + annualRate, 1 / 12) - 1;
  const n = Math.round(years * 12);
  if (r === 0) return initial + monthly * n;
  return Math.round(initial * Math.pow(1 + r, n) + monthly * ((Math.pow(1 + r, n) - 1) / r));
}

/**
 * Guardar dinheiro numa meta (ou resgatar, com valor negativo).
 * O dinheiro sai de verdade da conta escolhida: vira um lançamento de "Aplicação / resgate",
 * que mexe no saldo mas não conta como gasto. Sem conta escolhida (ou sem contas), só a meta muda,
 * para quem guarda fora das contas cadastradas.
 */
export function contributeToGoal<S extends FinanceState>(
  state: S,
  goalId: ID,
  amount: Cents,
  opts: { date: ISODate; accountId?: ID; txId: ID },
): S {
  const goal = state.goals.find((g) => g.id === goalId);
  if (!goal || amount === 0) return state;
  // Resgate não tira mais do que a meta tem.
  const value = amount < 0 ? -Math.min(goal.saved, -amount) : amount;
  if (value === 0) return state;
  const goals = state.goals.map((g) =>
    g.id === goalId ? { ...g, saved: g.saved + value, contributions: [...g.contributions, { date: opts.date, amount: value }] } : g,
  );
  const account = opts.accountId && state.accounts.some((a) => a.id === opts.accountId) ? opts.accountId : undefined;
  if (!account) return { ...state, goals };
  const tx: Transaction = {
    id: opts.txId,
    date: opts.date,
    description: value > 0 ? `Guardado na meta ${goal.name}` : `Resgate da meta ${goal.name}`,
    amount: -value,
    categoryId: 'investimento',
    accountId: account,
    source: 'manual',
    fingerprint: fingerprintManual(`acc:${account}`, opts.txId),
    goalId,
  };
  const transactions = [tx, ...state.transactions].sort((a, b) => b.date.localeCompare(a.date));
  return { ...state, goals, transactions };
}
