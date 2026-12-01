import { describe, expect, it } from 'vitest';

import { creditScoreTips } from '../creditScore';
import { emptyState } from '../state';
import type { FinanceState } from '../types';

const TODAY = '2026-12-01';

function base(): FinanceState {
  return { ...emptyState('2026-11-01'), profile: { ...emptyState('2026-11-01').profile, onboarded: true } };
}

describe('como subir o score', () => {
  it('sem pendências: elogia as contas em dia e traz as dicas gerais', () => {
    const tips = creditScoreTips(base(), TODAY);
    expect(tips.find((t) => t.id === 'atrasadas')?.status).toBe('ok');
    expect(tips.some((t) => t.id === 'cadastro-positivo')).toBe(true);
    expect(tips.some((t) => t.id === 'limite')).toBe(false); // sem cartão, sem dica de limite
  });

  it('conta atrasada vem primeiro', () => {
    const s = base();
    s.bills = [{ id: 'b', name: 'Internet', amount: -12000, dueDate: '2026-11-20', categoryId: 'casa', paid: false, reminderDaysBefore: 2 }];
    const [first] = creditScoreTips(s, TODAY);
    expect(first.id).toBe('atrasadas');
    expect(first.status).toBe('atencao');
    expect(first.title).toBe('1 conta atrasada');
  });

  it('limite muito usado e muitas parcelas viram alerta e dica', () => {
    const s = base();
    s.cards = [{ id: 'c', name: 'Nubank', limit: 100000, closingDay: 3, dueDay: 10, color: '#000', paidInvoices: [] }];
    s.plans = Array.from({ length: 5 }, (_, i) => ({
      id: `p${i}`,
      cardId: 'c',
      description: `Compra ${i}`,
      categoryId: 'compras',
      installmentAmount: -5000,
      total: 10,
      firstDueMonth: '2026-12',
      purchaseTotal: 50000,
      createdAt: '2026-11-20',
    }));
    const tips = creditScoreTips(s, TODAY);
    expect(tips.find((t) => t.id === 'limite')?.status).toBe('atencao');
    expect(tips.find((t) => t.id === 'parcelas')?.title).toBe('5 compras parceladas em aberto');
  });

  it('quem quer sair das dívidas recebe a dica de negociar', () => {
    const s = base();
    s.profile.objective = 'sair_dividas';
    expect(creditScoreTips(s, TODAY).some((t) => t.id === 'negociar')).toBe(true);
  });
});
