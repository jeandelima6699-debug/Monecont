import { describe, expect, it } from 'vitest';

import { emptyState } from '../state';
import { statementEntries } from '../statement';
import type { FinanceState, InstallmentPlan, Transaction } from '../types';

const tx = (id: string, date: string, amount = -1000, extra: Partial<Transaction> = {}): Transaction => ({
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

const plan = (id: string, createdAt: string): InstallmentPlan => ({
  id,
  cardId: 'c',
  description: 'Geladeira',
  categoryId: 'casa',
  installmentAmount: -30000,
  total: 10,
  firstDueMonth: '2027-01',
  purchaseTotal: 300000,
  createdAt,
});

function state(): FinanceState {
  return { ...emptyState('2026-12-01'), transactions: [tx('hoje', '2026-12-01'), tx('ontem', '2026-11-30'), tx('velho', '2026-10-01')], plans: [] };
}

describe('extrato', () => {
  it('"Recentes" atravessa a virada do mês: o gasto de ontem (30/11) aparece em 01/12', () => {
    const ids = statementEntries(state(), { recent: '2026-12-01' }).map((e) => e.id);
    expect(ids).toEqual(['hoje', 'ontem']);
  });

  it('por mês, cada lançamento fica no mês da sua data', () => {
    expect(statementEntries(state(), { month: '2026-11' }).map((e) => e.id)).toEqual(['ontem']);
  });

  it('compra parcelada aparece no dia da compra, com o valor total', () => {
    const s = { ...state(), plans: [plan('p1', '2026-11-30')] };
    const e = statementEntries(s, { recent: '2026-12-01' }).find((x) => x.id === 'p1');
    expect(e).toMatchObject({ kind: 'plan', date: '2026-11-30', amount: -300000 });
  });

  it('parcelamento vindo da fatura importada não aparece duas vezes', () => {
    const s = { ...state(), plans: [plan('p1', '2026-11-30')], transactions: [tx('parc', '2026-11-30', -30000, { installment: { planId: 'p1', number: 3, total: 10 } })] };
    const ids = statementEntries(s, { recent: '2026-12-01' }).map((e) => e.id);
    expect(ids).toEqual(['parc']);
  });
});
