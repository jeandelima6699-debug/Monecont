import { describe, expect, it } from 'vitest';

import { listPayments } from '../agenda';
import { paymentTransactions, removeTransaction, transactionLinks, unmarkPayment } from '../remove';
import { accountBalance } from '../budget';
import { startingPoint } from '../start';
import { emptyState } from '../state';
import type { FinanceState, Recurrence, Transaction } from '../types';

const tx = (id: string, date: string, amount: number, extra: Partial<Transaction> = {}): Transaction => ({
  id,
  date,
  description: id,
  amount,
  categoryId: 'mercado',
  accountId: 'a',
  source: 'manual',
  fingerprint: id,
  ...extra,
});

const rec = (id: string, amount: number, day: number, extra: Partial<Recurrence> = {}): Recurrence => ({
  id,
  name: id,
  kind: amount < 0 ? 'despesa' : 'receita',
  amount,
  dayOfMonth: day,
  categoryId: 'moradia',
  matchKey: id.toUpperCase(),
  variable: false,
  active: true,
  accountId: 'a',
  reminderDaysBefore: 2,
  paidMonths: [],
  ...extra,
});

function base(): FinanceState {
  const s = emptyState('2026-11-10');
  return {
    ...s,
    profile: { ...s.profile, onboarded: true, createdAt: '2026-11-10' },
    accounts: [{ id: 'a', name: 'Conta', kind: 'corrente', initialBalance: 200000 }],
    recurrences: [rec('salario', 450000, 5)],
  };
}

describe('apagar um lançamento desfaz o que ele fez', () => {
  it('lançamento errado com "Repete todo mês": apagando com a fixa, o livre volta ao valor de antes', () => {
    const before = base();
    const livreAntes = startingPoint(before, '2026-11-20').free;
    // Lançou R$ 300 por engano marcando "Repete todo mês": criou a fixa junto.
    const errado: FinanceState = {
      ...before,
      recurrences: [...before.recurrences, rec('engano', -30000, 20)],
      transactions: [tx('t1', '2026-11-20', -30000, { recurrenceId: 'engano' })],
    };
    expect(transactionLinks(errado, 't1').recurrence?.onlyThis).toBe(true);

    // Só o lançamento: o dinheiro volta, mas a fixa continua e volta a ser descontada.
    const soLancamento = removeTransaction(errado, 't1');
    expect(soLancamento.transactions).toHaveLength(0);
    expect(soLancamento.recurrences.map((r) => r.id)).toContain('engano');
    expect(startingPoint(soLancamento, '2026-11-20').free).toBe(livreAntes - 30000);

    // Com a fixa: tudo volta como era.
    const tudo = removeTransaction(errado, 't1', { withRecurrence: true });
    expect(tudo.recurrences.map((r) => r.id)).not.toContain('engano');
    expect(startingPoint(tudo, '2026-11-20').free).toBe(livreAntes);
  });

  it('"Paguei" de uma fixa: apagar devolve a fixa para "a pagar" no mês', () => {
    const s: FinanceState = {
      ...base(),
      recurrences: [rec('aluguel', -120000, 15, { paidMonths: ['2026-10', '2026-11'] })],
      transactions: [
        tx('out', '2026-10-15', -120000, { recurrenceId: 'aluguel', description: 'aluguel' }),
        tx('nov', '2026-11-15', -120000, { recurrenceId: 'aluguel', description: 'aluguel' }),
      ],
    };
    expect(transactionLinks(s, 'nov').recurrence?.onlyThis).toBe(false);
    const out = removeTransaction(s, 'nov');
    expect(out.recurrences[0].paidMonths).toEqual(['2026-10']);
    expect(out.transactions.map((t) => t.id)).toEqual(['out']);
  });

  it('apagando a fixa junto, os pagamentos antigos ficam, só sem o vínculo', () => {
    const s: FinanceState = {
      ...base(),
      recurrences: [rec('aluguel', -120000, 15)],
      transactions: [tx('out', '2026-10-15', -120000, { recurrenceId: 'aluguel' }), tx('nov', '2026-11-15', -120000, { recurrenceId: 'aluguel' })],
    };
    const out = removeTransaction(s, 'nov', { withRecurrence: true });
    expect(out.recurrences).toHaveLength(0);
    expect(out.transactions).toEqual([{ ...s.transactions[0], recurrenceId: undefined }]);
  });

  it('conta avulsa paga: volta para "a pagar" (com vínculo e em lançamentos antigos sem vínculo)', () => {
    const bill = { id: 'b', name: 'IPVA', amount: -90000, dueDate: '2026-11-25', categoryId: 'impostos', paid: true, paidAt: '2026-11-20', reminderDaysBefore: 3 };
    const comVinculo: FinanceState = { ...base(), bills: [bill], transactions: [tx('p', '2026-11-20', -90000, { billId: 'b', description: 'IPVA' })] };
    expect(removeTransaction(comVinculo, 'p').bills[0]).toMatchObject({ paid: false, paidAt: undefined });
    const antigo: FinanceState = { ...comVinculo, transactions: [tx('p', '2026-11-20', -90000, { description: 'IPVA' })] };
    expect(removeTransaction(antigo, 'p').bills[0].paid).toBe(false);
  });

  it('pagamento de fatura: a fatura volta para "a pagar"', () => {
    const card = { id: 'c', name: 'Nubank', limit: 500000, closingDay: 28, dueDay: 5, color: '#000000', paidInvoices: ['2026-11', '2026-12'] };
    const s: FinanceState = {
      ...base(),
      cards: [card],
      transactions: [tx('f', '2026-11-30', -50000, { categoryId: 'fatura', description: 'Pagamento fatura Nubank', invoice: { cardId: 'c', month: '2026-12' } })],
    };
    expect(removeTransaction(s, 'f').cards[0].paidInvoices).toEqual(['2026-11']);
  });

  it('lançamento comum: só some e o saldo volta', () => {
    const s: FinanceState = { ...base(), transactions: [tx('t', '2026-11-20', -5000)] };
    expect(transactionLinks(s, 't')).toEqual({});
    const out = removeTransaction(s, 't');
    expect(out.transactions).toHaveLength(0);
    expect(out.recurrences).toBe(s.recurrences);
  });
});

describe('compra no cartão numa fatura já paga pelo app', () => {
  const card = { id: 'c', name: 'Nubank', limit: 500000, closingDay: 3, dueDay: 10, color: '#000000', paidInvoices: ['2026-11'] };
  // Compra de 02/11 caiu na fatura de novembro (fechou dia 3). A fatura apareceu, a pessoa tocou "Paguei".
  const comPagamento = (invoiceLink: boolean): FinanceState => ({
    ...base(),
    cards: [card],
    transactions: [
      tx('pag', '2026-11-30', -20000, {
        categoryId: 'fatura',
        description: 'Pagamento fatura Nubank',
        ...(invoiceLink ? { invoice: { cardId: 'c', month: '2026-11' } } : {}),
      }),
      tx('compra', '2026-11-02', -20000, { accountId: undefined, cardId: 'c' }),
    ],
  });

  it('acha o pagamento ligado (também em pagamentos antigos, sem vínculo)', () => {
    expect(transactionLinks(comPagamento(true), 'compra').invoicePayment?.payment.id).toBe('pag');
    expect(transactionLinks(comPagamento(false), 'compra').invoicePayment?.payment.id).toBe('pag');
  });

  it('apagando a compra com o pagamento, o saldo da conta volta ao que era', () => {
    const s = comPagamento(false);
    const out = removeTransaction(s, 'compra', { withInvoicePayment: true });
    expect(out.transactions).toHaveLength(0);
    expect(out.cards[0].paidInvoices).toEqual([]);
    expect(startingPoint(out, '2026-11-30').balanceNow).toBe(200000);
  });

  it('sem a opção, o pagamento fica (era o bug)', () => {
    const out = removeTransaction(comPagamento(false), 'compra');
    expect(out.transactions.map((t) => t.id)).toEqual(['pag']);
  });

  it('fatura que venceu antes do ponto de partida não aparece como atrasada', () => {
    const s: FinanceState = {
      ...base(),
      profile: { ...base().profile, createdAt: '2026-11-28' },
      cards: [{ ...card, paidInvoices: [] }],
      transactions: [tx('compra', '2026-11-02', -20000, { accountId: undefined, cardId: 'c' })],
    };
    expect(listPayments(s, '2026-11-30').filter((p) => p.kind === 'fatura' && p.month === '2026-11')).toEqual([]);
    // Uma compra na fatura aberta continua aparecendo.
    const aberta = { ...s, transactions: [tx('nova', '2026-11-20', -5000, { accountId: undefined, cardId: 'c' })] };
    expect(listPayments(aberta, '2026-11-30').some((p) => p.kind === 'fatura' && p.month === '2026-12')).toBe(true);
  });
});

describe('desmarcar "paga" (Paguei sem querer)', () => {
  const bill = { id: 'b', name: 'Aluguel mãe', amount: -113000, dueDate: '2026-12-01', categoryId: 'moradia', paid: true, paidAt: '2026-12-01', reminderDaysBefore: 3 };

  it('conta avulsa: o lançamento sai, a conta volta para "a pagar" e o saldo volta', () => {
    const s: FinanceState = { ...base(), bills: [bill], transactions: [tx('p', '2026-12-01', -113000, { billId: 'b', description: 'Aluguel mãe' })] };
    expect(paymentTransactions(s, { kind: 'conta', refId: 'b', month: '2026-12' }).map((t) => t.id)).toEqual(['p']);
    const r = unmarkPayment(s, { kind: 'conta', refId: 'b', month: '2026-12' });
    expect(r.fromStatement).toBe(false);
    expect(r.removed).toHaveLength(1);
    expect(r.state.transactions).toHaveLength(0);
    expect(r.state.bills[0]).toMatchObject({ paid: false, paidAt: undefined });
    expect(accountBalance(r.state, 'a')).toBe(200000);
    expect(listPayments(r.state, '2026-12-01').find((p) => p.refId === 'b')?.paid).toBe(false);
  });

  it('fixa do mês: só o pagamento daquele mês é desfeito', () => {
    const s: FinanceState = {
      ...base(),
      recurrences: [rec('aluguel', -120000, 15, { paidMonths: ['2026-11', '2026-12'] })],
      transactions: [
        tx('nov', '2026-11-15', -120000, { recurrenceId: 'aluguel' }),
        tx('dez', '2026-12-01', -120000, { recurrenceId: 'aluguel' }),
      ],
    };
    const r = unmarkPayment(s, { kind: 'fixa', refId: 'aluguel', month: '2026-12' });
    expect(r.state.transactions.map((t) => t.id)).toEqual(['nov']);
    expect(r.state.recurrences[0].paidMonths).toEqual(['2026-11']);
  });

  it('fatura: o pagamento sai e a fatura volta para "a pagar"', () => {
    const card = { id: 'c', name: 'Nubank', limit: 500000, closingDay: 28, dueDay: 5, color: '#000000', paidInvoices: ['2026-12'] };
    const s: FinanceState = {
      ...base(),
      cards: [card],
      transactions: [tx('f', '2026-12-01', -50000, { categoryId: 'fatura', description: 'Pagamento fatura Nubank', invoice: { cardId: 'c', month: '2026-12' } })],
    };
    const r = unmarkPayment(s, { kind: 'fatura', refId: 'c', month: '2026-12' });
    expect(r.state.transactions).toHaveLength(0);
    expect(r.state.cards[0].paidInvoices).toEqual([]);
  });

  it('pagamento que veio do extrato importado não é desfeito', () => {
    const s: FinanceState = {
      ...base(),
      recurrences: [rec('aluguel', -120000, 15)],
      transactions: [tx('imp', '2026-12-01', -120000, { recurrenceId: 'aluguel', source: 'importacao' })],
    };
    const r = unmarkPayment(s, { kind: 'fixa', refId: 'aluguel', month: '2026-12' });
    expect(r.fromStatement).toBe(true);
    expect(r.state).toBe(s);
  });
});
