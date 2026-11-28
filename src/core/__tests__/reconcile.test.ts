import { describe, expect, it } from 'vitest';

import { fixedExpenses, monthStatus, variableSpent } from '../budget';
import { listPayments } from '../agenda';
import { categorize } from '../categories';
import { fingerprintAll } from '../import/dedup';
import { prepareImport, applyImport } from '../import/pipeline';
import { reconcileRecurrences } from '../reconcile';
import { emptyState } from '../state';
import { merchantKey } from '../text';
import type { FinanceState, Recurrence, Transaction } from '../types';

const TODAY = '2026-11-27';

const fixa = (over: Partial<Recurrence> & Pick<Recurrence, 'id' | 'name' | 'amount' | 'dayOfMonth' | 'categoryId'>): Recurrence => ({
  kind: over.amount < 0 ? 'despesa' : 'receita',
  matchKey: merchantKey(over.name),
  variable: false,
  active: true,
  accountId: 'a',
  reminderDaysBefore: 2,
  paidMonths: [],
  ...over,
});

let n = 0;
const imported = (date: string, description: string, amount: number): Transaction => ({
  id: `i${++n}`,
  date,
  description,
  amount,
  categoryId: categorize(description, amount, []).categoryId,
  accountId: 'a',
  source: 'importacao',
  fingerprint: fingerprintAll('acc:a', [{ date, amount, description }])[0],
});

function base(): FinanceState {
  return {
    ...emptyState(TODAY),
    accounts: [{ id: 'a', name: 'Itaú', kind: 'corrente', initialBalance: 0 }],
  };
}

/** Extrato de 2 meses com aluguel por Pix, internet da Claro e o mercado do dia a dia. */
const extrato = () => [
  imported('2026-10-05', 'PIX ENVIADO JOAO SILVA', -150000),
  imported('2026-10-12', 'CLARO NXT', -9990),
  imported('2026-10-15', 'SUPERMERCADO BOM', -42000),
  imported('2026-11-05', 'PIX ENVIADO JOAO SILVA', -150000),
  imported('2026-11-12', 'CLARO NXT', -9990),
  imported('2026-11-18', 'SUPERMERCADO BOM', -38000),
];

describe('fixa cadastrada à mão depois do extrato importado', () => {
  it('o Pix do extrato vira o pagamento do aluguel, sem contar duas vezes', () => {
    const aluguel = fixa({ id: 'alu', name: 'Aluguel', amount: -150000, dayOfMonth: 5, categoryId: 'moradia' });
    const s = { ...base(), transactions: extrato(), recurrences: [aluguel] };
    const before = variableSpent(s, '2026-11');
    const { state, linked } = reconcileRecurrences(s);

    expect(linked).toBe(2);
    const pix = state.transactions.filter((t) => t.description.startsWith('PIX ENVIADO'));
    expect(pix.every((t) => t.recurrenceId === 'alu' && t.categoryId === 'moradia')).toBe(true);
    // Antes o aluguel entrava como fixa E como gasto do dia a dia.
    expect(before).toBe(150000 + 9990 + 38000);
    expect(variableSpent(state, '2026-11')).toBe(9990 + 38000);
    expect(monthStatus(state, TODAY).committed).toBe(fixedExpenses(state));
    // E aparece como paga em novembro.
    const nov = listPayments(state, TODAY).find((p) => p.refId === 'alu' && p.month === '2026-11');
    expect(nov?.paid).toBe(true);
  });

  it('não liga gasto de valor bem diferente nem de outra categoria', () => {
    const academia = fixa({ id: 'acad', name: 'Academia', amount: -10000, dayOfMonth: 15, categoryId: 'academia' });
    const s = { ...base(), transactions: extrato(), recurrences: [academia] };
    expect(reconcileRecurrences(s).linked).toBe(0);
  });

  it('é estável: rodar de novo não muda nada', () => {
    const aluguel = fixa({ id: 'alu', name: 'Aluguel', amount: -150000, dayOfMonth: 5, categoryId: 'moradia' });
    const once = reconcileRecurrences({ ...base(), transactions: extrato(), recurrences: [aluguel] }).state;
    const twice = reconcileRecurrences(once);
    expect(twice.linked + twice.merged + twice.removed).toBe(0);
    expect(twice.state).toBe(once);
  });
});

describe('fixa cadastrada antes de importar', () => {
  it('a importação reconhece o pagamento e não sugere a mesma conta com outro nome', () => {
    const s = {
      ...base(),
      recurrences: [
        fixa({ id: 'alu', name: 'Aluguel', amount: -150000, dayOfMonth: 5, categoryId: 'moradia' }),
        fixa({ id: 'net', name: 'Internet', amount: -9990, dayOfMonth: 12, categoryId: 'telefone' }),
      ],
    };
    let k = 0;
    const p = prepareImport(
      s,
      { format: 'pdf', kind: 'conta', warnings: [], transactions: extrato().map(({ date, description, amount }) => ({ date, description, amount })) },
      { accountId: 'a' },
      'extrato.pdf',
      () => `n${++k}`,
    );
    const byDesc = (d: string) => p.newTransactions.filter((t) => t.description === d).map((t) => t.recurrenceId);
    expect(byDesc('PIX ENVIADO JOAO SILVA')).toEqual(['alu', 'alu']);
    expect(byDesc('CLARO NXT')).toEqual(['net', 'net']);
    expect(p.suggestions.map((x) => x.name)).not.toContain('Claro Nxt');
    expect(p.suggestions.filter((x) => x.kind === 'despesa' && Math.abs(x.amount) === 150000)).toHaveLength(0);
  });
});

describe('dados que já ficaram misturados', () => {
  it('junta "Internet" (à mão) com "Claro Nxt" (do extrato) numa fixa só', () => {
    const s = {
      ...base(),
      transactions: extrato().map((t) => (t.description === 'CLARO NXT' ? { ...t, recurrenceId: 'claro' } : t)),
      recurrences: [
        fixa({ id: 'net', name: 'Internet', amount: -9990, dayOfMonth: 10, categoryId: 'telefone', reminderDaysBefore: 3 }),
        fixa({ id: 'claro', name: 'Claro Nxt', amount: -9990, dayOfMonth: 12, categoryId: 'telefone', matchKey: 'CLARO NXT' }),
      ],
    };
    const { state, merged } = reconcileRecurrences(s);
    expect(merged).toBe(1);
    expect(state.recurrences.filter((r) => r.categoryId === 'telefone')).toHaveLength(1);
    const net = state.recurrences.find((r) => r.id === 'net')!;
    expect(net.name).toBe('Internet');
    expect(net.reminderDaysBefore).toBe(3);
    expect(net.matchKey).toBe('CLARO NXT');
    expect(state.transactions.filter((t) => t.description === 'CLARO NXT').every((t) => t.recurrenceId === 'net')).toBe(true);
    expect(fixedExpenses(state)).toBe(9990);
  });

  it('apaga o "Paguei" do mês em que o extrato trouxe o pagamento', () => {
    const aluguel = fixa({ id: 'alu', name: 'Aluguel', amount: -150000, dayOfMonth: 5, categoryId: 'moradia', paidMonths: ['2026-11'] });
    const paguei: Transaction = {
      id: 'm1',
      date: '2026-11-03',
      description: 'Aluguel',
      amount: -150000,
      categoryId: 'moradia',
      accountId: 'a',
      source: 'manual',
      fingerprint: 'acc:a|manual:m1',
      recurrenceId: 'alu',
    };
    const s = { ...base(), transactions: [paguei, ...extrato()], recurrences: [aluguel] };
    const { state, removed } = reconcileRecurrences(s);
    expect(removed).toBe(1);
    expect(state.transactions.some((t) => t.id === 'm1')).toBe(false);
    expect(state.transactions.filter((t) => t.recurrenceId === 'alu')).toHaveLength(2);
  });

  it('duas mensalidades iguais cadastradas à mão continuam separadas', () => {
    const s = {
      ...base(),
      recurrences: [
        fixa({ id: 'e1', name: 'Escola Ana', amount: -80000, dayOfMonth: 10, categoryId: 'educacao' }),
        fixa({ id: 'e2', name: 'Escola Bia', amount: -80000, dayOfMonth: 10, categoryId: 'educacao' }),
      ],
    };
    expect(reconcileRecurrences(s).merged).toBe(0);
  });

  it('importar o mesmo extrato de novo depois de arrumar não duplica nada', () => {
    const aluguel = fixa({ id: 'alu', name: 'Aluguel', amount: -150000, dayOfMonth: 5, categoryId: 'moradia' });
    const s = reconcileRecurrences({ ...base(), transactions: extrato(), recurrences: [aluguel] }).state;
    let k = 0;
    const p = prepareImport(
      s,
      { format: 'pdf', kind: 'conta', warnings: [], transactions: extrato().map(({ date, description, amount }) => ({ date, description, amount })) },
      { accountId: 'a' },
      'extrato.pdf',
      () => `r${++k}`,
    );
    expect(p.newTransactions).toHaveLength(0);
    const after = reconcileRecurrences(applyImport(s, p, [], () => `x${++k}`)).state;
    expect(after.transactions).toHaveLength(s.transactions.length);
  });
});
