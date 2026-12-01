import { describe, expect, it } from 'vitest';

import { averageCardSpend, rankCards } from '../cardAdvisor';
import { PREMIUM_CARDS } from '../cardCatalog';
import { emptyState } from '../state';
import type { FinanceState } from '../types';

const A = { dollar: 5, milheiro: 2000, loungeVisit: 10000 };

describe('cartão ideal', () => {
  it('calcula pontos, valor em milhas e anuidade depois da isenção', () => {
    // R$ 25 mil/mês = US$ 5 mil/mês. Caixa Ícone: 5 pts/US$ → 300 mil pontos/ano → R$ 6.000 a R$ 20 o milheiro.
    const r = rankCards({ monthlySpend: 2500000, intlShare: 0, travelsPerYear: 0, wantsLounge: false }, A);
    const icone = r.find((x) => x.card.id === 'caixa-icone')!;
    expect(icone.pointsYear).toBe(300000);
    expect(icone.pointsValue).toBe(600000);
    expect(icone.feePaid).toBe(0); // isenta a partir de R$ 25 mil
    expect(icone.net).toBe(600000);
  });

  it('meia anuidade na faixa intermediária e cheia abaixo dela', () => {
    const half = rankCards({ monthlySpend: 1300000, intlShare: 0, travelsPerYear: 0, wantsLounge: false }, A).find((x) => x.card.id === 'caixa-icone')!;
    expect(half.feePaid).toBe(82500);
    const full = rankCards({ monthlySpend: 500000, intlShare: 0, travelsPerYear: 0, wantsLounge: false }, A).find((x) => x.card.id === 'caixa-icone')!;
    expect(full.feePaid).toBe(165000);
  });

  it('isenção por investimento', () => {
    const r = rankCards({ monthlySpend: 100000, intlShare: 0, travelsPerYear: 0, wantsLounge: false, invested: 5000000 }, A);
    expect(r.find((x) => x.card.id === 'c6-carbon')!.feePaid).toBe(0);
  });

  it('salas VIP contam só para quem viaja e quer usar', () => {
    const sem = rankCards({ monthlySpend: 1000000, intlShare: 0, travelsPerYear: 6, wantsLounge: false }, A).find((x) => x.card.id === 'santander-unlimited')!;
    const com = rankCards({ monthlySpend: 1000000, intlShare: 0, travelsPerYear: 6, wantsLounge: true }, A).find((x) => x.card.id === 'santander-unlimited')!;
    expect(sem.loungeValue).toBe(0);
    expect(com.loungeVisits).toBe(12);
    expect(com.net - sem.net).toBe(120000);
  });

  it('gasto no exterior usa a pontuação internacional', () => {
    const br = rankCards({ monthlySpend: 1000000, intlShare: 0, travelsPerYear: 0, wantsLounge: false }, A).find((x) => x.card.id === 'brb-dux')!;
    const fora = rankCards({ monthlySpend: 1000000, intlShare: 1, travelsPerYear: 0, wantsLounge: false }, A).find((x) => x.card.id === 'brb-dux')!;
    expect(fora.pointsYear / br.pointsYear).toBeCloseTo(7 / 5);
  });

  it('não indica cartão por convite nem o que exige investimento que a pessoa não tem', () => {
    const ids = rankCards({ monthlySpend: 5000000, intlShare: 0.2, travelsPerYear: 4, wantsLounge: true }, A).map((x) => x.card.id);
    expect(ids).not.toContain('itau-private');
    expect(ids).not.toContain('bradesco-aeternum');
    expect(rankCards({ monthlySpend: 5000000, intlShare: 0, travelsPerYear: 0, wantsLounge: false, invested: 600000000 }, A).map((x) => x.card.id)).toContain('bradesco-aeternum');
  });

  it('o ranking vem do maior ganho líquido para o menor', () => {
    const r = rankCards({ monthlySpend: 2000000, intlShare: 0.1, travelsPerYear: 4, wantsLounge: true }, A);
    for (let i = 1; i < r.length; i++) expect(r[i - 1].net).toBeGreaterThanOrEqual(r[i].net);
  });

  it('todo cartão do catálogo tem pontuação e anuidade coerentes', () => {
    for (const c of PREMIUM_CARDS) {
      expect(c.ptsBR).toBeGreaterThan(0);
      expect(c.ptsIntl).toBeGreaterThanOrEqual(c.ptsBR);
      expect(c.annualFee).toBeGreaterThanOrEqual(0);
    }
    expect(new Set(PREMIUM_CARDS.map((c) => c.id)).size).toBe(PREMIUM_CARDS.length);
  });

  it('gasto médio no cartão: compras e parcelamentos dos últimos 90 dias', () => {
    const s: FinanceState = {
      ...emptyState('2026-12-01'),
      transactions: [
        { id: 'a', date: '2026-11-20', description: 'x', amount: -300000, categoryId: 'mercado', cardId: 'c', source: 'manual', fingerprint: 'a' },
        { id: 'b', date: '2026-11-20', description: 'pagto', amount: -100000, categoryId: 'fatura', accountId: 'acc', source: 'manual', fingerprint: 'b' },
        { id: 'c', date: '2026-06-01', description: 'velho', amount: -900000, categoryId: 'mercado', cardId: 'c', source: 'manual', fingerprint: 'c' },
      ],
      plans: [{ id: 'p', cardId: 'c', description: 'tv', categoryId: 'compras', installmentAmount: -50000, total: 6, firstDueMonth: '2026-12', purchaseTotal: 300000, createdAt: '2026-11-10' }],
    };
    expect(averageCardSpend(s, '2026-12-01')).toBe(200000);
  });
});
