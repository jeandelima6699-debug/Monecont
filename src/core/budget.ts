import { createPlanForPurchase, planLastMonth, plansDueInMonth } from './cards';
import { categoryById } from './categories';
import { addMonths, dayOf, daysInMonth, monthOf } from './dates';
import { sum } from './money';
import type { Card, Category, Cents, FinanceState, ID, InstallmentPlan, ISODate, MonthKey, Transaction } from './types';

/**
 * Regime de competência: cada gasto conta no mês em que aconteceu.
 * Parcelas de cartão contam no mês em que a fatura vence, sempre pelo plano de parcelamento.
 * Movimentações (pagar fatura, aplicar, transferir) não contam como gasto nem renda.
 */

export function isMovementTx(state: Pick<FinanceState, 'categories'>, t: Transaction): boolean {
  return categoryById(state.categories, t.categoryId).group === 'movimentacao';
}

export function txInMonth(state: FinanceState, month: MonthKey): Transaction[] {
  return state.transactions.filter((t) => monthOf(t.date) === month && !isMovementTx(state, t));
}

/** Gasto variável: não é conta fixa nem parcela. */
function isVariableExpense(state: FinanceState, t: Transaction) {
  return t.amount < 0 && !t.recurrenceId && !t.installment && !isMovementTx(state, t);
}

export function variableSpent(state: FinanceState, month: MonthKey): Cents {
  return Math.abs(sum(state.transactions.filter((t) => monthOf(t.date) === month && isVariableExpense(state, t)).map((t) => t.amount)));
}

export function actualIncome(state: FinanceState, month: MonthKey): Cents {
  return sum(txInMonth(state, month).filter((t) => t.amount > 0).map((t) => t.amount));
}

/** Meses com dados anteriores ao mês atual (até `limit`). */
export function historyMonths(state: FinanceState, current: MonthKey, limit = 3): MonthKey[] {
  const months = new Set(state.transactions.map((t) => monthOf(t.date)));
  const out: MonthKey[] = [];
  for (let i = 1; i <= 24 && out.length < limit; i++) {
    const m = addMonths(current, -i);
    if (months.has(m)) out.push(m);
  }
  return out;
}

export function averageVariable(state: FinanceState, current: MonthKey): Cents {
  const months = historyMonths(state, current);
  if (!months.length) {
    // Sem histórico: extrapola o mês atual pelo ritmo até hoje.
    const spent = variableSpent(state, current);
    return spent;
  }
  return Math.round(sum(months.map((m) => variableSpent(state, m))) / months.length);
}

export function expectedIncome(state: FinanceState, current: MonthKey): Cents {
  const rec = sum(state.recurrences.filter((r) => r.active && r.kind === 'receita').map((r) => r.amount));
  if (rec > 0) return rec;
  const months = historyMonths(state, current);
  if (months.length) return Math.round(sum(months.map((m) => actualIncome(state, m))) / months.length);
  return actualIncome(state, current);
}

export function fixedExpenses(state: FinanceState): Cents {
  return Math.abs(sum(state.recurrences.filter((r) => r.active && r.kind === 'despesa').map((r) => r.amount)));
}

export function installmentsDue(plans: InstallmentPlan[], month: MonthKey): Cents {
  return Math.abs(sum(plansDueInMonth(plans, month).map((x) => x.inst.amount)));
}

export function billsDue(state: FinanceState, month: MonthKey): Cents {
  return Math.abs(sum(state.bills.filter((b) => !b.paid && monthOf(b.dueDate) === month).map((b) => b.amount)));
}

export function goalContributions(state: FinanceState): Cents {
  return sum(state.goals.filter((g) => g.saved < g.target).map((g) => g.monthlyContribution));
}

/**
 * Quanto saiu das contas para a meta no mês (lançamentos "Guardado na meta" menos resgates).
 * Só conta o que tem lançamento: o que foi guardado fora das contas, ou registrado antes de a meta
 * tirar da conta, não saiu do dinheiro do mês.
 */
export function goalSavedFromAccounts(state: FinanceState, goalId: ID, month: MonthKey): Cents {
  return Math.max(0, -sum(state.transactions.filter((t) => t.goalId === goalId && monthOf(t.date) === month).map((t) => t.amount)));
}

/**
 * Quanto as metas levam da renda do mês: o maior entre o aporte planejado e o que de fato saiu
 * das contas para ela no mês. Guardar além do plano sai do "livre para gastar"; guardar o que já
 * estava planejado não desconta duas vezes. Meta completa só conta o que entrou nela no mês.
 */
export function goalsCommitted(state: FinanceState, month: MonthKey): Cents {
  return sum(
    state.goals.map((g) => {
      const done = goalSavedFromAccounts(state, g.id, month);
      const planned = g.saved < g.target ? g.monthlyContribution : 0;
      return Math.max(planned, done);
    }),
  );
}

export interface MonthProjection {
  month: MonthKey;
  income: Cents;
  fixed: Cents;
  installments: Cents;
  bills: Cents;
  goals: Cents;
  variable: Cents;
  /** Sobra prevista (pode ser negativa). */
  balance: Cents;
  isCurrent: boolean;
}

export interface ProjectionOptions {
  months?: number;
  extraPlans?: InstallmentPlan[];
  /** Ajuste no gasto variável (ex.: -0.2 = cortar 20%). */
  variableFactor?: number;
  extraIncome?: { month: MonthKey; amount: Cents }[];
}

/** Linha do tempo: os próximos meses, começando pelo atual. */
export function projectTimeline(state: FinanceState, current: MonthKey, opts: ProjectionOptions = {}): MonthProjection[] {
  const months = opts.months ?? 12;
  const plans = [...state.plans, ...(opts.extraPlans ?? [])];
  const income = expectedIncome(state, current);
  const fixed = fixedExpenses(state);
  const goals = goalContributions(state);
  const avgVar = Math.round(averageVariable(state, current) * (1 + (opts.variableFactor ?? 0)));
  const out: MonthProjection[] = [];
  for (let i = 0; i < months; i++) {
    const month = addMonths(current, i);
    const isCurrent = i === 0;
    const variable = isCurrent ? Math.max(variableSpent(state, month), avgVar) : avgVar;
    const extra = sum((opts.extraIncome ?? []).filter((e) => e.month === month).map((e) => e.amount));
    const monthIncome = (isCurrent ? Math.max(income, actualIncome(state, month)) : income) + extra;
    const inst = installmentsDue(plans, month);
    const bills = billsDue(state, month);
    out.push({
      month,
      income: monthIncome,
      fixed,
      installments: inst,
      bills,
      goals: isCurrent ? goalsCommitted(state, month) : goals,
      variable,
      balance: monthIncome - fixed - inst - bills - (isCurrent ? goalsCommitted(state, month) : goals) - variable,
      isCurrent,
    });
  }
  return out;
}

export interface MonthStatus {
  month: MonthKey;
  income: Cents;
  committed: Cents; // fixas + parcelas + contas + metas
  variableBudget: Cents;
  variableSpent: Cents;
  freeToSpend: Cents;
  usedRatio: number;
  daysLeft: number;
}

/** "Livre para gastar": o que sobra para o variável depois de tudo que já tem destino. */
export function monthStatus(state: FinanceState, todayISO: string): MonthStatus {
  const month = monthOf(todayISO);
  const income = Math.max(expectedIncome(state, month), actualIncome(state, month));
  const committed = fixedExpenses(state) + installmentsDue(state.plans, month) + billsDue(state, month) + goalsCommitted(state, month);
  const variableBudget = income - committed;
  const spent = variableSpent(state, month);
  return {
    month,
    income,
    committed,
    variableBudget,
    variableSpent: spent,
    freeToSpend: variableBudget - spent,
    usedRatio: variableBudget > 0 ? spent / variableBudget : 1,
    daysLeft: daysInMonth(month) - dayOf(todayISO),
  };
}

export interface CategorySpend {
  category: Category;
  amount: Cents;
}

/** Gasto por categoria no mês, incluindo parcelas pelo plano. */
export function spendByCategory(state: FinanceState, month: MonthKey): CategorySpend[] {
  const totals = new Map<ID, Cents>();
  for (const t of txInMonth(state, month)) {
    if (t.amount >= 0 || t.installment) continue;
    totals.set(t.categoryId, (totals.get(t.categoryId) ?? 0) + Math.abs(t.amount));
  }
  for (const { plan, inst } of plansDueInMonth(state.plans, month)) {
    totals.set(plan.categoryId, (totals.get(plan.categoryId) ?? 0) + Math.abs(inst.amount));
  }
  return [...totals.entries()]
    .map(([id, amount]) => ({ category: categoryById(state.categories, id), amount }))
    .sort((a, b) => b.amount - a.amount);
}

export function accountBalance(state: FinanceState, accountId: ID): Cents {
  const acc = state.accounts.find((a) => a.id === accountId);
  return (acc?.initialBalance ?? 0) + sum(state.transactions.filter((t) => t.accountId === accountId && !t.inOpeningBalance).map((t) => t.amount));
}

/** Dia em que o saldo da conta foi informado (cadastro ou última correção). */
export function balanceSince(state: Pick<FinanceState, 'accounts' | 'profile'>, accountId: ID): ISODate | undefined {
  const acc = state.accounts.find((a) => a.id === accountId);
  return acc?.since ?? state.profile.createdAt;
}

/**
 * Lançamento numa conta com data anterior ao dia em que o saldo foi informado:
 * o dinheiro pode já ter saído (ou entrado) antes de a pessoa digitar o saldo.
 */
export function isBeforeBalance(state: Pick<FinanceState, 'accounts' | 'profile'>, accountId: ID | undefined, date: ISODate): boolean {
  if (!accountId) return false;
  const since = balanceSince(state, accountId);
  return !!since && date < since;
}

export function totalBalance(state: FinanceState): Cents {
  return sum(state.accounts.map((a) => accountBalance(state, a.id)));
}

/** Parcelamentos terminando: "em março você ganha R$ 289/mês de folga". */
export function upcomingReliefs(state: FinanceState, current: MonthKey, horizon = 6) {
  return state.plans
    .map((p) => ({ plan: p, last: planLastMonth(p) }))
    .filter(({ last }) => last >= current && last <= addMonths(current, horizon))
    .map(({ plan, last }) => ({ plan, freeFrom: addMonths(last, 1), amount: Math.abs(plan.installmentAmount) }))
    .sort((a, b) => a.freeFrom.localeCompare(b.freeFrom));
}

export interface PurchaseOption {
  installments: number;
  installmentAmount: Cents;
  minBalance: Cents;
  negativeMonths: MonthKey[];
  timeline: MonthProjection[];
}

/** Simula uma compra no cartão em várias opções de parcelamento. */
export function simulatePurchase(
  state: FinanceState,
  args: { card: Card; total: Cents; purchaseDate: string; options?: number[]; current: MonthKey },
): PurchaseOption[] {
  const options = args.options ?? [1, 3, 6, 10, 12];
  return options.map((n) => {
    const plan = createPlanForPurchase({
      id: `sim-${n}`,
      card: args.card,
      description: 'Simulação',
      categoryId: 'compras',
      total: args.total,
      installments: n,
      purchaseDate: args.purchaseDate,
    });
    const timeline = projectTimeline(state, args.current, { extraPlans: [plan] });
    return {
      installments: n,
      installmentAmount: Math.abs(plan.installmentAmount),
      minBalance: Math.min(...timeline.map((m) => m.balance)),
      negativeMonths: timeline.filter((m) => m.balance < 0).map((m) => m.month),
      timeline,
    };
  });
}
