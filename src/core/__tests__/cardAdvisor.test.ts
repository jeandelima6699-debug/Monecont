import { describe, expect, it } from 'vitest';

import { averageCardSpend, cardMoment, eligibleCards, rankCards, requirementText } from '../cardAdvisor';
import { ALL_CARDS, BASIC_CARDS, PREMIUM_CARDS } from '../cardCatalog';
import { emptyState } from '../state';
import type { FinanceState } from '../types';

const A = { dollar: 5, milheiro: 2000, loungeVisit: 10000 };

describe('cartão ideal', () => {
  it('calcula pontos, valor em milhas e anuidade depois da isenção', () => {
    // R$ 25 mil/mês = US$ 5 mil/mês. Caixa Ícone: 5 pts/US$ → 300 mil pontos/ano → R$ 6.000 a R$ 20 o milheiro.
    const r = rankCards({ monthlySpend: 2500000, intlShare: 0, travelsPerYear: 0, wantsLounge: false, income: 2000000 }, A);
    const icone = r.find((x) => x.card.id === 'caixa-icone')!;
    expect(icone.pointsYear).toBe(300000);
    expect(icone.pointsValue).toBe(600000);
    expect(icone.feePaid).toBe(0); // isenta a partir de R$ 25 mil
    expect(icone.net).toBe(600000);
  });

  it('meia anuidade na faixa intermediária e cheia abaixo dela', () => {
    const half = rankCards({ monthlySpend: 1300000, intlShare: 0, travelsPerYear: 0, wantsLounge: false, income: 2000000 }, A).find((x) => x.card.id === 'caixa-icone')!;
    expect(half.feePaid).toBe(82500);
    const full = rankCards({ monthlySpend: 500000, intlShare: 0, travelsPerYear: 0, wantsLounge: false, income: 2000000 }, A).find((x) => x.card.id === 'caixa-icone')!;
    expect(full.feePaid).toBe(165000);
  });

  it('isenção por investimento', () => {
    const r = rankCards({ monthlySpend: 100000, intlShare: 0, travelsPerYear: 0, wantsLounge: false, invested: 5000000, income: 2000000 }, A);
    expect(r.find((x) => x.card.id === 'c6-carbon')!.feePaid).toBe(0);
  });

  it('salas VIP contam só para quem viaja e quer usar', () => {
    const sem = rankCards({ monthlySpend: 1000000, intlShare: 0, travelsPerYear: 6, wantsLounge: false, income: 2000000 }, A).find((x) => x.card.id === 'santander-unlimited')!;
    const com = rankCards({ monthlySpend: 1000000, intlShare: 0, travelsPerYear: 6, wantsLounge: true, income: 2000000 }, A).find((x) => x.card.id === 'santander-unlimited')!;
    expect(sem.loungeValue).toBe(0);
    expect(com.loungeVisits).toBe(12);
    expect(com.net - sem.net).toBe(120000);
  });

  it('gasto no exterior usa a pontuação internacional', () => {
    const br = rankCards({ monthlySpend: 1000000, intlShare: 0, travelsPerYear: 0, wantsLounge: false, income: 2000000 }, A).find((x) => x.card.id === 'brb-dux')!;
    const fora = rankCards({ monthlySpend: 1000000, intlShare: 1, travelsPerYear: 0, wantsLounge: false, income: 2000000 }, A).find((x) => x.card.id === 'brb-dux')!;
    expect(fora.pointsYear / br.pointsYear).toBeCloseTo(7 / 5);
  });

  it('não indica cartão por convite nem o que exige investimento que a pessoa não tem', () => {
    const ids = rankCards({ monthlySpend: 5000000, intlShare: 0.2, travelsPerYear: 4, wantsLounge: true, income: 2000000 }, A).map((x) => x.card.id);
    expect(ids).not.toContain('itau-private');
    expect(ids).not.toContain('bradesco-aeternum');
    expect(rankCards({ monthlySpend: 5000000, intlShare: 0, travelsPerYear: 0, wantsLounge: false, invested: 600000000 }, A).map((x) => x.card.id)).toContain('bradesco-aeternum');
  });

  it('não indica o Inter Win para quem não tem R$ 1 milhão no Inter', () => {
    const base = { monthlySpend: 3000000, intlShare: 0.2, travelsPerYear: 6, wantsLounge: true, income: 3000000 };
    expect(rankCards({ ...base, invested: 50000000 }, A).map((x) => x.card.id)).not.toContain('inter-win');
    expect(rankCards({ ...base, invested: 100000000 }, A).map((x) => x.card.id)).toContain('inter-win');
  });

  it('renda abaixo do que os bancos pedem: premium sai, os básicos ficam', () => {
    const cards = eligibleCards({ monthlySpend: 300000, intlShare: 0, travelsPerYear: 0, wantsLounge: false, income: 500000, invested: 0 });
    expect(cards.filter((c) => c.tier !== 'basico').map((c) => c.id)).toEqual(['revolut-ultra']);
    expect(cards.filter((c) => c.tier === 'basico')).toHaveLength(BASIC_CARDS.length);
  });

  it('quem ganha pouco e gasta pouco recebe um cartão sem anuidade em primeiro', () => {
    const [first] = rankCards({ monthlySpend: 150000, intlShare: 0, travelsPerYear: 0, wantsLounge: false, income: 300000, moment: 'comecar' }, A);
    expect(first.card.tier).toBe('basico');
    expect(first.feePaid).toBe(0);
    expect(first.card.id).toBe('inter-gold'); // único básico com cashback garantido
    expect(first.cashbackValue).toBe(4500); // 0,25% de R$ 1.500 × 12
  });

  it('reorganizando as contas: só sem anuidade, com limite garantido primeiro', () => {
    const r = rankCards({ monthlySpend: 2000000, intlShare: 0, travelsPerYear: 4, wantsLounge: true, income: 3000000, invested: 100000000, moment: 'reorganizar' }, A);
    expect(r.every((x) => x.card.annualFee === 0)).toBe(true);
    expect(r[0].card.securedLimit).toBe(true);
  });

  it('o momento vem dos dados: atraso ou dívida, renda menor, renda maior', () => {
    const s = { ...emptyState('2026-11-01') };
    s.profile = { ...s.profile, onboarded: true, objective: 'controle' };
    expect(cardMoment(s, '2026-12-01')).toBe('comecar');
    s.recurrences = [{ id: 'sal', name: 'Salário', amount: 1200000, kind: 'receita', dayOfMonth: 5, categoryId: 'salario', active: true, paidMonths: [], variable: false, matchKey: 'salario', reminderDaysBefore: 0 }];
    expect(cardMoment(s, '2026-12-01')).toBe('crescer');
    s.profile = { ...s.profile, objective: 'sair_dividas' };
    expect(cardMoment(s, '2026-12-01')).toBe('reorganizar');
  });

  it('basta uma das condições: renda, investimento ou gasto', () => {
    const p = { monthlySpend: 100000, intlShare: 0, travelsPerYear: 0, wantsLounge: false };
    const has = (over: object) => eligibleCards({ ...p, ...over }).some((c) => c.id === 'itau-the-one');
    expect(has({ income: 1000000 })).toBe(false);
    expect(has({ income: 1500000 })).toBe(true);
    expect(has({ income: 0, invested: 15000000 })).toBe(true);
    const zenith = (over: object) => eligibleCards({ ...p, ...over }).some((c) => c.id === 'sicoob-zenith');
    expect(zenith({ monthlySpend: 3000000 })).toBe(true);
  });

  it('cartão de relacionamento sempre tem requisito conhecido', () => {
    for (const c of PREMIUM_CARDS.filter((x) => x.access === 'relacionamento')) expect(c.requires, c.id).toBeDefined();
    expect(requirementText(PREMIUM_CARDS.find((c) => c.id === 'inter-win')!)).toBe('Pede R$ 1 milhão investidos no Inter');
    expect(requirementText(PREMIUM_CARDS.find((c) => c.id === 'itau-the-one')!)).toBe('Pede renda a partir de R$ 15 mil/mês ou R$ 150 mil investidos no Itaú');
  });

  it('o ranking vem do maior ganho líquido para o menor', () => {
    const r = rankCards({ monthlySpend: 2000000, intlShare: 0.1, travelsPerYear: 4, wantsLounge: true, income: 2000000 }, A);
    for (let i = 1; i < r.length; i++) expect(r[i - 1].net).toBeGreaterThanOrEqual(r[i].net);
  });

  it('todo cartão do catálogo tem pontuação e anuidade coerentes', () => {
    for (const c of BASIC_CARDS) {
      expect(c.annualFee).toBe(0);
      expect(c.tier).toBe('basico');
    }
    for (const c of PREMIUM_CARDS) {
      expect(c.ptsBR).toBeGreaterThan(0);
      expect(c.ptsIntl).toBeGreaterThanOrEqual(c.ptsBR);
      expect(c.annualFee).toBeGreaterThanOrEqual(0);
    }
    expect(new Set(ALL_CARDS.map((c) => c.id)).size).toBe(ALL_CARDS.length);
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
