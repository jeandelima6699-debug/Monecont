import { addDays, monthOf } from './dates';
import type { Cents, FinanceState, ID, InstallmentPlan, ISODate, MonthKey, Transaction } from './types';

/**
 * Linhas do extrato do app: os lançamentos e as compras parceladas.
 * A compra parcelada não vira transação (as parcelas contam pelo plano, na fatura de cada mês),
 * mas a pessoa precisa achá-la no extrato no dia em que comprou.
 */

export type StatementEntry =
  | { kind: 'tx'; id: ID; date: ISODate; amount: Cents; categoryId: ID; tx: Transaction }
  | { kind: 'plan'; id: ID; date: ISODate; amount: Cents; categoryId: ID; plan: InstallmentPlan };

/** "Recentes": últimos 30 dias, atravessando a virada do mês. */
export const RECENT_DAYS = 30;

export type StatementPeriod = { recent: ISODate } | { month: MonthKey };

export function statementEntries(state: Pick<FinanceState, 'transactions' | 'plans'>, period: StatementPeriod): StatementEntry[] {
  const inPeriod =
    'recent' in period
      ? (d: ISODate) => d >= addDays(period.recent, -(RECENT_DAYS - 1))
      : (d: ISODate) => monthOf(d) === period.month;
  // Parcelamento que veio da fatura importada já aparece pelas linhas "3/10": não repete.
  const fromInvoice = new Set(state.transactions.flatMap((t) => (t.installment ? [t.installment.planId] : [])));
  const entries: StatementEntry[] = [
    ...state.transactions
      .filter((t) => inPeriod(t.date))
      .map((t): StatementEntry => ({ kind: 'tx', id: t.id, date: t.date, amount: t.amount, categoryId: t.categoryId, tx: t })),
    ...state.plans
      .filter((p) => !fromInvoice.has(p.id) && inPeriod(p.createdAt))
      .map((p): StatementEntry => ({ kind: 'plan', id: p.id, date: p.createdAt, amount: -Math.abs(p.purchaseTotal), categoryId: p.categoryId, plan: p })),
  ];
  return entries.sort((a, b) => b.date.localeCompare(a.date));
}
