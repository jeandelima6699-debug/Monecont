import { PREMIUM_CARDS, type PremiumCard } from './cardCatalog';
import { addDays } from './dates';
import { formatBRL } from './money';
import type { Cents, FinanceState, ISODate } from './types';

/**
 * "Cartão ideal": qual cartão premium rende mais para o jeito que a pessoa gasta.
 * Cálculo determinístico: pontos do ano viram milhas (valor do milheiro), somam as salas VIP
 * que ela de fato usaria e descontam a anuidade que sobra depois da isenção.
 * A IA, quando existir, só explica este resultado.
 */

export interface CardProfile {
  /** Gasto médio por mês no cartão. */
  monthlySpend: Cents;
  /** Parte do gasto feita em moeda estrangeira (0 a 1). */
  intlShare: number;
  /** Viagens de avião por ano (ida e volta). */
  travelsPerYear: number;
  /** Sala VIP faz diferença para a pessoa. */
  wantsLounge: boolean;
  /** Quanto tem investido (para isenções e cartões de relacionamento). */
  invested?: Cents;
}

export interface CardAssumptions {
  /** Reais por dólar (PTAX do Banco Central). */
  dollar: number;
  /** Quanto vale um milheiro (1.000 milhas), em centavos. */
  milheiro: Cents;
  /** Quanto vale uma ida à sala VIP (o que se gastaria no aeroporto), em centavos. */
  loungeVisit: Cents;
}

/** Referências de 01/12/2026: dólar PTAX R$ 5,57; milheiro conservador R$ 18; sala VIP R$ 100 por ida. */
export const DEFAULT_CARD_ASSUMPTIONS: CardAssumptions = { dollar: 5.57, milheiro: 1800, loungeVisit: 10000 };

export interface CardScore {
  card: PremiumCard;
  pointsYear: number;
  pointsValue: Cents;
  feePaid: Cents;
  feeNote: string;
  loungeVisits: number;
  loungeValue: Cents;
  /** Ganho líquido no ano: milhas + salas VIP − anuidade. */
  net: Cents;
  reasons: string[];
}

function feeFor(card: PremiumCard, p: CardProfile): { fee: Cents; note: string } {
  const w = card.waiver;
  if (card.annualFee === 0) return { fee: 0, note: 'Sem anuidade' };
  if (w?.fullAtInvested && (p.invested ?? 0) >= w.fullAtInvested) return { fee: 0, note: `Isenta com ${formatBRL(w.fullAtInvested)} investidos` };
  if (w?.fullAtSpend && p.monthlySpend >= w.fullAtSpend) return { fee: 0, note: `Isenta gastando a partir de ${formatBRL(w.fullAtSpend)}/mês` };
  if (w?.halfAtSpend && p.monthlySpend >= w.halfAtSpend) return { fee: Math.round(card.annualFee / 2), note: `50% de desconto (gasto acima de ${formatBRL(w.halfAtSpend)}/mês)` };
  const next = w?.halfAtSpend ?? w?.fullAtSpend;
  return { fee: card.annualFee, note: next ? `Anuidade cheia; desconto a partir de ${formatBRL(next)}/mês` : 'Anuidade cheia' };
}

function loungeVisitsFor(card: PremiumCard, p: CardProfile): number {
  if (!p.wantsLounge) return 0;
  const trips = Math.max(0, p.travelsPerYear) * 2; // ida e volta
  if (card.lounge === 'ilimitado') return trips;
  if (card.lounge === 'limitado') return Math.min(4, trips);
  if (card.lounge === 'proprio') return Math.round(trips / 2); // só no aeroporto da sala
  return 0;
}

export function eligibleCards(p: CardProfile, catalog: PremiumCard[] = PREMIUM_CARDS): PremiumCard[] {
  return catalog.filter((c) => c.access !== 'convite' && (c.minInvested === undefined || (p.invested ?? 0) >= c.minInvested));
}

export function rankCards(p: CardProfile, a: CardAssumptions = DEFAULT_CARD_ASSUMPTIONS, catalog: PremiumCard[] = PREMIUM_CARDS): CardScore[] {
  const intl = Math.min(1, Math.max(0, p.intlShare));
  const usdMonth = p.monthlySpend / 100 / a.dollar;
  return eligibleCards(p, catalog)
    .map((card) => {
      const pointsYear = Math.round(12 * usdMonth * ((1 - intl) * card.ptsBR + intl * card.ptsIntl));
      const pointsValue = Math.round((pointsYear / 1000) * a.milheiro);
      const { fee, note } = feeFor(card, p);
      const loungeVisits = loungeVisitsFor(card, p);
      const loungeValue = loungeVisits * a.loungeVisit;
      const net = pointsValue + loungeValue - fee;
      const reasons = [
        `${pointsYear.toLocaleString('pt-BR')} pontos por ano (${card.ptsBR.toLocaleString('pt-BR')} por dólar no Brasil${card.ptsIntl !== card.ptsBR ? `, ${card.ptsIntl.toLocaleString('pt-BR')} no exterior` : ''}), cerca de ${formatBRL(pointsValue)} em milhas`,
        note,
      ];
      if (loungeVisits) reasons.push(`${loungeVisits} idas à sala VIP no ano (${card.loungeNote})`);
      if (card.access === 'relacionamento') reasons.push('Exige relacionamento ou investimento no banco');
      return { card, pointsYear, pointsValue, feePaid: fee, feeNote: note, loungeVisits, loungeValue, net, reasons };
    })
    .sort((x, y) => y.net - x.net);
}

/**
 * Gasto médio mensal nos cartões nos últimos 90 dias (compras e parcelamentos pelo valor total).
 * Volta 0 se não há compra no cartão: a tela pede o valor.
 */
export function averageCardSpend(state: Pick<FinanceState, 'transactions' | 'plans' | 'categories'>, todayISO: ISODate): Cents {
  const from = addDays(todayISO, -89);
  const moving = new Set(state.categories.filter((c) => c.group === 'movimentacao').map((c) => c.id));
  const tx = state.transactions
    .filter((t) => t.cardId && t.amount < 0 && !t.installment && t.date >= from && t.date <= todayISO && !moving.has(t.categoryId))
    .reduce((s, t) => s - t.amount, 0);
  const plans = state.plans.filter((p) => p.createdAt >= from && p.createdAt <= todayISO).reduce((s, p) => s + Math.abs(p.purchaseTotal), 0);
  return Math.round((tx + plans) / 3);
}
