import { listPayments } from './agenda';
import { invoiceDueMonth, invoiceFor } from './cards';
import { addMonths, monthOf } from './dates';
import type { Bill, Card, FinanceState, ID, MonthKey, Recurrence, Transaction } from './types';

/**
 * Apagar um lançamento desfaz o que ele fez.
 *
 * Um lançamento pode ter marcado algo como pago (uma fixa do mês, uma conta avulsa, uma
 * fatura) ou ter criado uma fixa ("Repete todo mês"). Se só o lançamento some, o dinheiro
 * volta para a conta mas a fixa continua descontada do "livre para gastar", e a pessoa
 * vê o valor sem voltar. Aqui o app acha essas ligações e desfaz junto.
 */

export interface TransactionLinks {
  /** Fixa ligada ao lançamento. `onlyThis`: nenhum outro lançamento pertence a ela (provavelmente nasceu deste). */
  recurrence?: { recurrence: Recurrence; month: MonthKey; onlyThis: boolean };
  /** Conta avulsa que este lançamento marcou como paga. */
  bill?: Bill;
  /** Fatura que este lançamento marcou como paga. */
  invoice?: { card: Card; month: MonthKey };
  /**
   * Compra no cartão cuja fatura foi marcada como paga no app ("Paguei"): o pagamento saiu da
   * conta. Apagar só a compra deixa esse pagamento lá e o saldo não volta.
   */
  invoicePayment?: { payment: Transaction; card: Card; month: MonthKey };
}

function invoicePaymentOf(state: FinanceState, t: Transaction): TransactionLinks['invoicePayment'] {
  const card = t.cardId ? state.cards.find((c) => c.id === t.cardId) : undefined;
  if (!card || t.installment) return undefined;
  const month = invoiceDueMonth(card, t.date);
  if (!card.paidInvoices.includes(month)) return undefined;
  const total = Math.abs(invoiceFor(state, card, month).total);
  const payment = state.transactions.find(
    (p) =>
      !p.cardId &&
      p.categoryId === 'fatura' &&
      (p.invoice
        ? p.invoice.cardId === card.id && p.invoice.month === month
        : // Pagamentos antigos, sem vínculo: mesmo cartão e mesmo valor da fatura.
          p.description === `Pagamento fatura ${card.name}` && Math.abs(p.amount) === total),
  );
  return payment ? { payment, card, month } : undefined;
}

function billOf(state: FinanceState, t: Transaction): Bill | undefined {
  if (t.billId) return state.bills.find((b) => b.id === t.billId && b.paid);
  // Lançamentos antigos, feitos antes do vínculo existir: mesmo nome, valor e dia do "Paguei".
  if (t.recurrenceId || t.invoice) return undefined;
  return state.bills.find((b) => b.paid && b.name === t.description && Math.abs(b.amount) === Math.abs(t.amount) && b.paidAt === t.date);
}

function invoiceOf(state: FinanceState, t: Transaction): { card: Card; month: MonthKey } | undefined {
  if (t.invoice) {
    const card = state.cards.find((c) => c.id === t.invoice!.cardId);
    return card && card.paidInvoices.includes(t.invoice.month) ? { card, month: t.invoice.month } : undefined;
  }
  // Lançamentos antigos: "Pagamento fatura <cartão>". Desmarca a fatura paga mais recente até o mês seguinte.
  if (t.categoryId !== 'fatura') return undefined;
  const card = state.cards.find((c) => t.description === `Pagamento fatura ${c.name}`);
  if (!card) return undefined;
  const limit = addMonths(monthOf(t.date), 1);
  const month = [...card.paidInvoices].filter((m) => m <= limit).sort().pop();
  return month ? { card, month } : undefined;
}

export function transactionLinks(state: FinanceState, id: ID): TransactionLinks {
  const t = state.transactions.find((x) => x.id === id);
  if (!t) return {};
  const links: TransactionLinks = {};
  if (t.recurrenceId) {
    const recurrence = state.recurrences.find((r) => r.id === t.recurrenceId);
    if (recurrence) {
      const onlyThis = !state.transactions.some((x) => x.id !== t.id && x.recurrenceId === recurrence.id);
      links.recurrence = { recurrence, month: monthOf(t.date), onlyThis };
    }
  }
  const bill = billOf(state, t);
  if (bill) links.bill = bill;
  const invoice = invoiceOf(state, t);
  if (invoice) links.invoice = invoice;
  const invoicePayment = invoicePaymentOf(state, t);
  if (invoicePayment) links.invoicePayment = invoicePayment;
  return links;
}

/**
 * Apaga o lançamento e desfaz o que ele marcou como pago.
 * Com `withRecurrence`, apaga também a fixa ligada (os outros lançamentos dela ficam, só sem o vínculo).
 * Com `withInvoicePayment`, apaga também o pagamento da fatura desta compra e a fatura volta para "a pagar".
 */
export function removeTransaction<S extends FinanceState>(
  state: S,
  id: ID,
  opts: { withRecurrence?: boolean; withInvoicePayment?: boolean } = {},
): S {
  const t = state.transactions.find((x) => x.id === id);
  if (!t) return state;
  const links = transactionLinks(state, id);
  let transactions = state.transactions.filter((x) => x.id !== id);
  let recurrences = state.recurrences;

  if (links.recurrence) {
    const { recurrence: r, month } = links.recurrence;
    if (opts.withRecurrence) {
      recurrences = recurrences.filter((x) => x.id !== r.id);
      transactions = transactions.map((x) => (x.recurrenceId === r.id ? { ...x, recurrenceId: undefined } : x));
    } else if (!transactions.some((x) => x.recurrenceId === r.id && monthOf(x.date) === month)) {
      // Sem outro pagamento no mês, a fixa volta para "a pagar".
      recurrences = recurrences.map((x) => (x.id === r.id ? { ...x, paidMonths: x.paidMonths.filter((m) => m !== month) } : x));
    }
  }

  let invoiceToUnmark = links.invoice;
  if (opts.withInvoicePayment && links.invoicePayment) {
    const { payment, card, month } = links.invoicePayment;
    transactions = transactions.filter((x) => x.id !== payment.id);
    invoiceToUnmark = { card, month };
  }

  const bills = links.bill ? state.bills.map((b) => (b.id === links.bill!.id ? { ...b, paid: false, paidAt: undefined } : b)) : state.bills;
  const unmark = invoiceToUnmark;
  const cards = unmark
    ? state.cards.map((c) => (c.id === unmark.card.id ? { ...c, paidInvoices: c.paidInvoices.filter((m) => m !== unmark.month) } : c))
    : state.cards;

  // Lançamento de "guardar na meta": apagar devolve o valor (a meta volta a ter o que tinha).
  const goals = t.goalId
    ? state.goals.map((g) => {
        if (g.id !== t.goalId) return g;
        const value = -t.amount;
        const i = g.contributions.findIndex((c) => c.amount === value && c.date === t.date);
        const contributions = i >= 0 ? g.contributions.filter((_, k) => k !== i) : g.contributions;
        return { ...g, saved: Math.max(0, g.saved - value), contributions };
      })
    : state.goals;

  return { ...state, transactions, recurrences, bills, cards, goals };
}

/**
 * Desmarcar "paga" (o "Paguei" apertado sem querer).
 *
 * Em Contas a pagar a pessoa vê a conta, não o lançamento. Desmarcar acha os lançamentos que
 * registraram aquele pagamento, apaga e devolve a conta para "a pagar": o dinheiro volta para
 * a conta e o "livre para gastar" volta a reservar o valor.
 * Pagamento que veio do extrato importado não é desfeito aqui: o banco diz que foi pago.
 */

export type PaymentRef = { kind: 'conta' | 'fixa' | 'fatura'; refId: ID; month: MonthKey };

/** Lançamentos que registraram o pagamento desta conta (avulsa, fixa do mês ou fatura). */
export function paymentTransactions(state: FinanceState, ref: PaymentRef): Transaction[] {
  return state.transactions.filter((t) => {
    const l = transactionLinks(state, t.id);
    if (ref.kind === 'conta') return l.bill?.id === ref.refId;
    if (ref.kind === 'fatura') return l.invoice?.card.id === ref.refId && l.invoice.month === ref.month;
    return l.recurrence?.recurrence.id === ref.refId && l.recurrence.month === ref.month;
  });
}

export interface UnmarkResult<S> {
  state: S;
  /** Lançamentos apagados. */
  removed: Transaction[];
  /** O extrato importado mostra o pagamento: nada foi mudado. */
  fromStatement: boolean;
}

export function unmarkPayment<S extends FinanceState>(state: S, ref: PaymentRef): UnmarkResult<S> {
  const linked = paymentTransactions(state, ref);
  const imported = linked.filter((t) => t.source !== 'manual');
  if (imported.length > 0) return { state, removed: [], fromStatement: true };

  let next = state;
  for (const t of linked) next = removeTransaction(next, t.id);

  // Garante o "a pagar" mesmo quando o "Paguei" não criou lançamento (ex.: sem conta cadastrada).
  if (ref.kind === 'conta') {
    next = { ...next, bills: next.bills.map((b) => (b.id === ref.refId ? { ...b, paid: false, paidAt: undefined } : b)) };
  } else if (ref.kind === 'fixa') {
    next = {
      ...next,
      recurrences: next.recurrences.map((r) => (r.id === ref.refId ? { ...r, paidMonths: r.paidMonths.filter((m) => m !== ref.month) } : r)),
    };
  } else {
    next = {
      ...next,
      cards: next.cards.map((c) => (c.id === ref.refId ? { ...c, paidInvoices: c.paidInvoices.filter((m) => m !== ref.month) } : c)),
    };
  }

  // Fatura que continua paga por um pagamento do extrato perto do vencimento (sem vínculo direto).
  const stillPaid = listPayments(next, `${ref.month}-01`, 0).some(
    (p) => p.kind === ref.kind && p.refId === ref.refId && p.month === ref.month && p.paid,
  );
  if (stillPaid) return { state, removed: [], fromStatement: true };

  return { state: next, removed: linked, fromStatement: false };
}
