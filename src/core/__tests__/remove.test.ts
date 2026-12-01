import { describe, expect, it } from 'vitest';

import { removeTransaction, transactionLinks } from '../remove';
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
