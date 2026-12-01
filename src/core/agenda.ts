import { invoiceFor } from './cards';
import { addDays, addMonths, dateInMonth, daysBetween, monthOf } from './dates';
import type { Cents, FinanceState, ID, ISODate, MonthKey } from './types';

export type PaymentKind = 'conta' | 'fixa' | 'fatura';

export interface Payment {
  /** Chave estável: `${kind}:${refId}:${mês}`. */
  key: string;
  kind: PaymentKind;
  refId: ID;
  month: MonthKey;
  name: string;
  amount: Cents; // positivo
  dueDate: ISODate;
  paid: boolean;
  overdue: boolean;
  categoryId: ID;
  reminderDaysBefore: number;
}

/**
 * Tudo que vence: contas avulsas, ocorrências das despesas fixas e faturas dos cartões.
 * Uma despesa fixa conta como paga quando há uma transação ligada a ela no mês
 * (por exemplo, vinda do extrato) ou quando a pessoa marca como paga.
 * Fixas e faturas que venceram antes do ponto de partida (o cadastro) não viram
 * "atrasadas": o que passou antes de a pessoa começar, passou.
 */
export function listPayments(state: FinanceState, todayISO: ISODate, monthsAhead = 1): Payment[] {
  const current = monthOf(todayISO);
  const months = [addMonths(current, -1), current];
  for (let i = 1; i <= monthsAhead; i++) months.push(addMonths(current, i));
  const start = state.profile?.createdAt ?? '';
  const out: Payment[] = [];

  for (const b of state.bills) {
    const m = monthOf(b.dueDate);
    if (!months.includes(m)) continue;
    out.push({
      key: `conta:${b.id}:${m}`,
      kind: 'conta',
      refId: b.id,
      month: m,
      name: b.name,
      amount: Math.abs(b.amount),
      dueDate: b.dueDate,
      paid: b.paid,
      overdue: !b.paid && b.dueDate < todayISO,
      categoryId: b.categoryId,
      reminderDaysBefore: b.reminderDaysBefore,
    });
  }

  for (const r of state.recurrences) {
    if (!r.active || r.kind !== 'despesa' || r.cardId) continue; // no cartão, entra na fatura
    for (const m of months) {
      const dueDate = dateInMonth(m, r.dayOfMonth);
      const paid =
        r.paidMonths.includes(m) || state.transactions.some((t) => t.recurrenceId === r.id && monthOf(t.date) === m);
      // Meses anteriores só aparecem se ficaram em aberto.
      if (m < current && paid) continue;
      if (!paid && dueDate < start) continue;
      out.push({
        key: `fixa:${r.id}:${m}`,
        kind: 'fixa',
        refId: r.id,
        month: m,
        name: r.name,
        amount: Math.abs(r.amount),
        dueDate,
        paid,
        overdue: !paid && dueDate < todayISO,
        categoryId: r.categoryId,
        reminderDaysBefore: r.reminderDaysBefore,
      });
    }
  }

  for (const c of state.cards) {
    for (const m of months) {
      const inv = invoiceFor(state, c, m);
      if (inv.total === 0) continue;
      const dueDate = dateInMonth(m, c.dueDay);
      // Pagamento de fatura visto no extrato da conta perto do vencimento também conta.
      const paid =
        c.paidInvoices.includes(m) ||
        state.transactions.some(
          (t) => t.categoryId === 'fatura' && t.amount < 0 && !t.cardId && Math.abs(daysBetween(t.date, dueDate)) <= 7,
        );
      if (m < current && paid) continue;
      if (!paid && dueDate < start) continue;
      out.push({
        key: `fatura:${c.id}:${m}`,
        kind: 'fatura',
        refId: c.id,
        month: m,
        name: `Fatura ${c.name}`,
        amount: Math.abs(inv.total),
        dueDate,
        paid,
        overdue: !paid && dueDate < todayISO,
        categoryId: 'fatura',
        reminderDaysBefore: 3,
      });
    }
  }
  return out.sort((a, b) => a.dueDate.localeCompare(b.dueDate));
}

export function upcoming(payments: Payment[], todayISO: ISODate, days = 10): Payment[] {
  const limit = addDays(todayISO, days);
  return payments.filter((p) => !p.paid && p.dueDate <= limit);
}

/** Datas e textos dos lembretes de uma conta. */
export function reminderSchedule(p: Payment): { date: ISODate; title: string; body: string }[] {
  const items: { date: ISODate; title: string; body: string }[] = [];
  if (p.reminderDaysBefore > 0) {
    items.push({
      date: addDays(p.dueDate, -p.reminderDaysBefore),
      title: `${p.name} vence em ${p.reminderDaysBefore} dia(s)`,
      body: 'Toque para ver os detalhes e marcar como paga.',
    });
  }
  items.push({ date: p.dueDate, title: `${p.name} vence hoje`, body: 'Pagar em dia mantém seu Índice subindo.' });
  return items;
}
