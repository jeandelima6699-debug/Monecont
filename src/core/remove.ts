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

  return { ...state, transactions, recurrences, bills, cards };
}
