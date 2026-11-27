import { addMonths, dayOf, monthDiff, monthOf } from './dates';
import { splitInstallments, sum } from './money';
import type { Card, Cents, FinanceState, ID, InstallmentPlan, ISODate, MonthKey } from './types';

/**
 * Mês de vencimento da fatura em que uma compra cai.
 * Compras feitas depois do dia de fechamento entram na fatura seguinte.
 */
export function invoiceDueMonth(card: Pick<Card, 'closingDay' | 'dueDay'>, purchaseDate: ISODate): MonthKey {
  let closingMonth = monthOf(purchaseDate);
  if (dayOf(purchaseDate) > card.closingDay) closingMonth = addMonths(closingMonth, 1);
  return card.dueDay > card.closingDay ? closingMonth : addMonths(closingMonth, 1);
}

/** Melhor dia de compra: o dia seguinte ao fechamento (mais tempo até pagar). */
export function bestPurchaseDay(card: Pick<Card, 'closingDay'>): number {
  return card.closingDay >= 28 ? 1 : card.closingDay + 1;
}

export function planInstallmentForMonth(plan: InstallmentPlan, month: MonthKey): { number: number; amount: Cents } | null {
  const n = monthDiff(plan.firstDueMonth, month) + 1;
  if (n < 1 || n > plan.total) return null;
  return { number: n, amount: plan.installmentAmount };
}

export function planLastMonth(plan: InstallmentPlan): MonthKey {
  return addMonths(plan.firstDueMonth, plan.total - 1);
}

export function plansDueInMonth(plans: InstallmentPlan[], month: MonthKey, cardId?: ID) {
  return plans
    .filter((p) => !cardId || p.cardId === cardId)
    .map((p) => ({ plan: p, inst: planInstallmentForMonth(p, month) }))
    .filter((x): x is { plan: InstallmentPlan; inst: { number: number; amount: Cents } } => x.inst !== null);
}

/** Cria o plano de uma compra parcelada feita agora. */
export function createPlanForPurchase(args: {
  id: ID;
  card: Card;
  description: string;
  categoryId: ID;
  total: Cents; // positivo
  installments: number;
  purchaseDate: ISODate;
}): InstallmentPlan {
  const parts = splitInstallments(args.total, args.installments);
  return {
    id: args.id,
    cardId: args.card.id,
    description: args.description,
    categoryId: args.categoryId,
    // Primeira parcela pode ter centavos a mais; usamos a parcela-base no plano
    // e o total informativo guarda o valor exato.
    installmentAmount: -parts[parts.length - 1],
    total: args.installments,
    firstDueMonth: invoiceDueMonth(args.card, args.purchaseDate),
    purchaseTotal: args.total,
    createdAt: args.purchaseDate,
  };
}

/**
 * Plano a partir de uma parcela vista na fatura importada ("GELADEIRA 07/10").
 * A parcela `number` vence em `dueMonth`; o plano começa `number - 1` meses antes.
 */
export function planFromImportedInstallment(args: {
  id: ID;
  cardId: ID;
  description: string;
  categoryId: ID;
  amount: Cents; // negativo
  number: number;
  total: number;
  dueMonth: MonthKey;
  createdAt: ISODate;
}): InstallmentPlan {
  return {
    id: args.id,
    cardId: args.cardId,
    description: args.description,
    categoryId: args.categoryId,
    installmentAmount: args.amount,
    total: args.total,
    firstDueMonth: addMonths(args.dueMonth, -(args.number - 1)),
    purchaseTotal: Math.abs(args.amount) * args.total,
    createdAt: args.createdAt,
  };
}

export interface InvoiceSummary {
  month: MonthKey;
  installments: Cents;
  purchases: Cents;
  total: Cents; // negativo
}

/** Fatura de um cartão num mês de vencimento: parcelas + compras à vista que caem nela. */
export function invoiceFor(state: FinanceState, card: Card, month: MonthKey): InvoiceSummary {
  const installments = sum(plansDueInMonth(state.plans, month, card.id).map((x) => x.inst.amount));
  const purchases = sum(
    state.transactions
      .filter((t) => t.cardId === card.id && !t.installment && invoiceDueMonth(card, t.date) === month)
      .filter((t) => state.categories.find((c) => c.id === t.categoryId)?.group !== 'movimentacao')
      .map((t) => t.amount),
  );
  return { month, installments, purchases, total: installments + purchases };
}

/**
 * Limite comprometido: fatura que está acumulando + fatura fechada ainda não vencida
 * (se não foi marcada como paga) + todas as parcelas futuras.
 */
export function committedLimit(state: FinanceState, card: Card, todayISO: ISODate) {
  const accumulating = invoiceDueMonth(card, todayISO);
  const previous = addMonths(accumulating, -1);
  const prevDue = `${previous}-${String(Math.min(card.dueDay, 28)).padStart(2, '0')}`;
  let openInvoices = Math.abs(invoiceFor(state, card, accumulating).total);
  if (prevDue >= todayISO && !card.paidInvoices.includes(previous)) {
    openInvoices += Math.abs(invoiceFor(state, card, previous).total);
  }
  let future = 0;
  for (const p of state.plans.filter((p) => p.cardId === card.id)) {
    for (let i = 1; i <= 48; i++) {
      const inst = planInstallmentForMonth(p, addMonths(accumulating, i));
      if (inst) future += inst.amount;
    }
  }
  const futureAbs = Math.abs(future);
  const used = openInvoices + futureAbs;
  return {
    accumulatingMonth: accumulating,
    openInvoices,
    futureInstallments: futureAbs,
    used,
    available: Math.max(0, card.limit - used),
    ratio: card.limit ? used / card.limit : 0,
  };
}
