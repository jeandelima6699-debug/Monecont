import { describe, expect, it } from 'vitest';

import { generateInsights } from '../advisor';
import { accountBalance, balanceSince, isBeforeBalance } from '../budget';
import { bankById, guessBank, initialBalanceFor, moneyOverview } from '../banks';
import { matchRecurrence, recurrenceFromEntry } from '../recurrence';
import { emptyState } from '../state';
import type { FinanceState, Transaction } from '../types';

const TODAY = '2026-11-27';

const tx = (id: string, accountId: string, amount: number): Transaction => ({
  id,
  date: TODAY,
  description: 'X',
  amount,
  categoryId: 'outros',
  accountId,
  source: 'manual',
  fingerprint: id,
});

function twoAccounts(): FinanceState {
  return {
    ...emptyState(TODAY),
    accounts: [
      { id: 'a', name: 'Conta Itaú', kind: 'corrente', initialBalance: 100000 },
      { id: 'b', name: 'Reserva', kind: 'poupanca', initialBalance: 500000, bank: 'nubank' },
    ],
    transactions: [tx('t1', 'a', -30000), tx('t2', 'b', 20000)],
  };
}

describe('bancos', () => {
  it('reconhece o banco pelo nome da conta ou cartão', () => {
    expect(guessBank('Nubank')?.id).toBe('nubank');
    expect(guessBank('Itaú Personnalité')?.id).toBe('itau');
    expect(guessBank('Cartão BB')?.id).toBe('bb');
    expect(guessBank('Mercado Pago')?.id).toBe('mercadopago');
    expect(guessBank('Internet')).toBeUndefined();
    expect(guessBank('Carteira')).toBeUndefined();
  });

  it('busca banco pelo id', () => {
    expect(bankById('caixa')?.name).toBe('Caixa');
    expect(bankById(undefined)).toBeUndefined();
  });
});

describe('seu dinheiro', () => {
  it('soma o saldo de todas as contas e lista cada uma com o banco', () => {
    const o = moneyOverview(twoAccounts());
    expect(o.total).toBe(100000 - 30000 + 500000 + 20000);
    expect(o.lines.map((l) => l.account.id)).toEqual(['b', 'a']); // maior saldo primeiro
    expect(o.lines[0].bank?.id).toBe('nubank'); // banco escolhido
    expect(o.lines[1].bank?.id).toBe('itau'); // banco deduzido do nome
  });

  it('corrige o saldo de hoje sem mexer nos lançamentos', () => {
    const s = twoAccounts();
    const initial = initialBalanceFor(s, 'a', 250000);
    const fixed = { ...s, accounts: s.accounts.map((a) => (a.id === 'a' ? { ...a, initialBalance: initial } : a)) };
    expect(accountBalance(fixed, 'a')).toBe(250000);
    expect(fixed.transactions).toHaveLength(2);
  });
});

describe('repete todo mês', () => {
  it('transforma o salário lançado em receita fixa no mesmo dia', () => {
    const r = recurrenceFromEntry({ description: 'Salário ACME', amount: 540000, date: '2026-11-05', categoryId: 'salario', accountId: 'a' });
    expect(r).toMatchObject({ kind: 'receita', amount: 540000, dayOfMonth: 5, accountId: 'a', active: true, variable: false });
    // O salário do mês que vem é reconhecido pela mesma recorrência.
    const rec = { ...r, id: 'r1', paidMonths: [] };
    expect(matchRecurrence({ description: 'SALARIO ACME', amount: 541000 }, [rec])?.id).toBe('r1');
  });

  it('despesa no cartão fica ligada ao cartão, não à conta', () => {
    const r = recurrenceFromEntry({ description: 'Netflix', amount: -5590, date: '2026-11-12', categoryId: 'assinaturas', accountId: 'a', cardId: 'c' });
    expect(r).toMatchObject({ kind: 'despesa', cardId: 'c', accountId: undefined, dayOfMonth: 12, reminderDaysBefore: 2 });
  });
});

describe('consultor sem histórico', () => {
  it('não fala em reserva ideal de R$ 0,00 quando ainda não conhece os gastos', () => {
    const s = { ...emptyState(TODAY), profile: { ...emptyState(TODAY).profile, objective: 'reserva' as const, onboarded: true } };
    const reserva = generateInsights(s, TODAY).find((i) => i.id === 'criar-reserva');
    expect(reserva).toBeDefined();
    expect(reserva?.body).not.toContain('R$ 0,00');
  });
});

describe('salário cadastrado à mão + extrato importado', () => {
  it('o salário do extrato entra como pagamento do "Salário" fixo, sem sugerir uma segunda renda', async () => {
    const { prepareImport } = await import('../import/pipeline');
    const base = twoAccounts();
    const salary = { ...recurrenceFromEntry({ description: 'Salário', amount: 450000, date: '2026-11-05', categoryId: 'salario', accountId: 'a' }), id: 'sal', paidMonths: [] };
    const s = { ...base, recurrences: [salary] };
    let n = 0;
    const p = prepareImport(
      s,
      { format: 'pdf', kind: 'conta', warnings: [], transactions: [{ date: '2026-11-05', description: 'PAGTO SALARIO ACME LTDA', amount: 452000 }] },
      { accountId: 'a' },
      'extrato.pdf',
      () => `n${++n}`,
    );
    expect(p.newTransactions[0].recurrenceId).toBe('sal');
    expect(p.suggestions.filter((x) => x.kind === 'receita')).toHaveLength(0);
  });

  it('não confunde uma renda extra de valor bem diferente com o salário', () => {
    const salary = { ...recurrenceFromEntry({ description: 'Salário', amount: 450000, date: '2026-11-05', categoryId: 'salario' }), id: 'sal', paidMonths: [] };
    expect(matchRecurrence({ description: 'PIX FREELA', amount: 80000, categoryId: 'salario' }, [salary])).toBeUndefined();
  });
});

describe('lançamento de antes do saldo informado', () => {
  const base = (): FinanceState => ({
    ...emptyState(TODAY),
    accounts: [{ id: 'a', name: 'Itaú', kind: 'corrente', initialBalance: 185000, since: TODAY }],
  });

  it('gasto que já estava no saldo informado aparece, mas não desconta de novo', () => {
    const s = base();
    s.transactions = [{ ...tx('old', 'a', -2500), date: '2026-11-26', inOpeningBalance: true }];
    expect(accountBalance(s, 'a')).toBe(185000);
    expect(initialBalanceFor(s, 'a', 185000)).toBe(185000);
  });

  it('gasto marcado para descontar mexe no saldo normalmente', () => {
    const s = base();
    s.transactions = [{ ...tx('old', 'a', -2500), date: '2026-11-26' }];
    expect(accountBalance(s, 'a')).toBe(182500);
  });

  it('sabe quando a data é anterior ao saldo informado', () => {
    const s = base();
    expect(isBeforeBalance(s, 'a', '2026-11-26')).toBe(true);
    expect(isBeforeBalance(s, 'a', TODAY)).toBe(false);
    expect(isBeforeBalance(s, undefined, '2026-11-26')).toBe(false);
  });

  it('conta antiga sem data usa o dia do cadastro', () => {
    const s = { ...base(), accounts: [{ id: 'a', name: 'Itaú', kind: 'corrente' as const, initialBalance: 0 }] };
    s.profile = { ...s.profile, createdAt: '2026-11-20' };
    expect(balanceSince(s, 'a')).toBe('2026-11-20');
    expect(isBeforeBalance(s, 'a', '2026-11-19')).toBe(true);
  });
});
