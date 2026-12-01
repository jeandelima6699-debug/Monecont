import { DEFAULT_REQUIREMENT, PREMIUM_CARDS, type CardRequirement, type PremiumCard } from './cardCatalog';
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
  /** Renda mensal. Sem ela, cartão que pede renda fica de fora (melhor não indicar do que indicar errado). */
  income?: Cents;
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

/** O que o banco pede para dar o cartão. Cartão de relacionamento sem requisito conhecido: null (fica de fora). */
export function requirementOf(card: PremiumCard): CardRequirement | null {
  if (card.requires) return card.requires;
  return card.access === 'aberto' ? DEFAULT_REQUIREMENT : null;
}

/** A pessoa cumpre UMA das condições do banco (renda, investimento ou gasto)? */
export function meetsRequirement(card: PremiumCard, p: CardProfile): boolean {
  if (card.access === 'convite') return false;
  const req = requirementOf(card);
  if (!req) return false;
  const conditions = [
    req.income !== undefined && (p.income ?? 0) >= req.income,
    req.invested !== undefined && (p.invested ?? 0) >= req.invested,
    req.spend !== undefined && p.monthlySpend >= req.spend,
  ];
  const hasAny = req.income !== undefined || req.invested !== undefined || req.spend !== undefined;
  return !hasAny || conditions.some(Boolean);
}

/** Valor redondo por extenso curto: R$ 15 mil, R$ 1 milhão, R$ 5 milhões. */
export function shortBRL(v: Cents): string {
  const reais = v / 100;
  if (reais >= 1_000_000 && reais % 100_000 === 0) {
    const m = reais / 1_000_000;
    return `R$ ${m.toLocaleString('pt-BR')} ${m === 1 ? 'milhão' : 'milhões'}`;
  }
  if (reais >= 1000 && reais % 1000 === 0) return `R$ ${(reais / 1000).toLocaleString('pt-BR')} mil`;
  return formatBRL(v);
}

/** "Pede renda a partir de R$ 15 mil/mês ou R$ 150 mil investidos no Itaú". */
export function requirementText(card: PremiumCard): string {
  const req = requirementOf(card);
  if (!req) return 'Por convite do banco';
  const parts: string[] = [];
  if (req.income !== undefined) parts.push(`renda a partir de ${shortBRL(req.income)}/mês`);
  if (req.invested !== undefined) parts.push(`${shortBRL(req.invested)} investidos no ${card.bank}`);
  if (req.spend !== undefined) parts.push(`gasto de ${shortBRL(req.spend)}/mês no cartão`);
  if (!parts.length) return 'Sem renda mínima';
  const text = parts.length > 1 ? `${parts.slice(0, -1).join(', ')} ou ${parts[parts.length - 1]}` : parts[0];
  return `Pede ${text}`;
}

export function eligibleCards(p: CardProfile, catalog: PremiumCard[] = PREMIUM_CARDS): PremiumCard[] {
  return catalog.filter((c) => meetsRequirement(c, p));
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
      reasons.push(requirementText(card));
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
