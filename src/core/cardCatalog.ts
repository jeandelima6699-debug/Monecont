import type { Cents } from './types';

/**
 * Catálogo de cartões premium (Black, Infinite, Legend) para o "Cartão ideal".
 *
 * É a "memória" do consultor: o cálculo determinístico usa estes números e a IA (quando o
 * chat existir) recebe esta mesma lista para explicar a escolha. Não existe API oficial de
 * benefícios de cartão; os dados vêm de comparativos especializados e mudam com frequência.
 * Revisar todo mês e sempre mostrar a data da conferência. A pessoa confirma no banco antes de pedir.
 *
 * Fontes (conferidas em 01/12/2026):
 * - viagemblack.com.br — "TOP 20 Melhores Cartões de Crédito do Brasil (2026)", 28/08/2026
 * - passageirodeprimeira.com — "Os 10 cartões que mais acumulam pontos e milhas", out/2026
 * - cartoesdecredito.me — fatores de pontuação de Santander Unlimited e Bradesco Aeternum
 */

export const CATALOG_CHECKED_AT = '2026-12-01';

export type CardAccess =
  /** Qualquer pessoa com renda compatível pode pedir. */
  | 'aberto'
  /** Exige investimento ou relacionamento no banco (ver `requires`). */
  | 'relacionamento'
  /** Só por convite (Private). Fica no catálogo, fora do ranking. */
  | 'convite';

export interface CardRequirement {
  income?: Cents;
  invested?: Cents;
  spend?: Cents;
}

export type LoungeAccess = 'ilimitado' | 'limitado' | 'proprio' | 'nenhum';

export interface PremiumCard {
  id: string;
  name: string;
  bank: string;
  network: 'Visa Infinite' | 'Mastercard Black' | 'Mastercard World Legend' | 'Elo Diners' | 'Outra';
  /** Pontos por dólar gasto no Brasil e no exterior (valor padrão, sem promoções). */
  ptsBR: number;
  ptsIntl: number;
  /** Programa de pontos. */
  program: string;
  /** Anuidade cheia por ano. */
  annualFee: Cents;
  /** Isenção: gasto mensal para 50% e para 100%; ou investimento no banco para 100%. */
  waiver?: { halfAtSpend?: Cents; fullAtSpend?: Cents; fullAtInvested?: Cents };
  lounge: LoungeAccess;
  loungeNote: string;
  access: CardAccess;
  /**
   * Para conseguir o cartão basta cumprir UMA destas condições (renda mensal, investimento no
   * banco ou gasto mensal no cartão). Sem este campo, vale `DEFAULT_REQUIREMENT` para cartões
   * abertos; cartão de relacionamento sem requisito conhecido fica fora do ranking.
   */
  requires?: CardRequirement;
  notes?: string;
}

const R = (reais: number): Cents => Math.round(reais * 100);

/** O que os bancos costumam pedir para um Black/Infinite aberto: renda a partir de R$ 10 mil. */
export const DEFAULT_REQUIREMENT: CardRequirement = { income: R(10000) };

export const PREMIUM_CARDS: PremiumCard[] = [
  {
    id: 'caixa-icone', name: 'Caixa Ícone Visa Infinite', bank: 'Caixa', network: 'Visa Infinite',
    ptsBR: 5, ptsIntl: 6, program: 'UAU Caixa', annualFee: R(1650),
    waiver: { halfAtSpend: R(12500), fullAtSpend: R(25000) },
    lounge: 'ilimitado', loungeNote: 'Visa Airport Companion e LoungeKey, ilimitado; até 20 convidados por ano', access: 'aberto',
  },
  {
    id: 'bb-altus', name: 'Ourocard Altus', bank: 'Banco do Brasil', network: 'Visa Infinite',
    ptsBR: 4, ptsIntl: 5, program: 'Livelo', annualFee: R(4000),
    waiver: { halfAtSpend: R(25000), fullAtSpend: R(40000) },
    lounge: 'ilimitado', loungeNote: 'Visa Airport Companion, LoungeKey e Casa BB; convidados ilimitados', access: 'aberto',
    notes: 'Pontuação sobe para 5 por dólar com fatura acima de R$ 40 mil.',
  },
  {
    id: 'bb-altus-liv', name: 'Ourocard Altus LIV', bank: 'Banco do Brasil', network: 'Visa Infinite',
    ptsBR: 3, ptsIntl: 4, program: 'Livelo', annualFee: R(3600),
    waiver: { halfAtSpend: R(15000), fullAtSpend: R(25000), fullAtInvested: R(2000000) },
    lounge: 'ilimitado', loungeNote: 'Visa Airport Companion e LoungeKey, ilimitado', access: 'aberto',
  },
  {
    id: 'brb-dux', name: 'BRB DUX Visa Infinite', bank: 'BRB', network: 'Visa Infinite',
    ptsBR: 5, ptsIntl: 7, program: 'Curtaí (Livelo para assinantes do Clube Dux+)', annualFee: R(4800),
    waiver: { halfAtSpend: R(25000), fullAtSpend: R(50000) },
    lounge: 'ilimitado', loungeNote: 'LoungeKey, Priority Pass e Visa Airport Companion; exige gasto mínimo mensal para usar', access: 'aberto',
    notes: 'Primeiro ano grátis em algumas ofertas.',
  },
  {
    id: 'santander-unlimited', name: 'Santander Unlimited', bank: 'Santander', network: 'Visa Infinite',
    ptsBR: 3, ptsIntl: 3.5, program: 'Esfera', annualFee: R(2200),
    waiver: { fullAtSpend: R(30000), fullAtInvested: R(5000000) },
    lounge: 'ilimitado', loungeNote: 'Visa Airport Companion e LoungeKey, ilimitado; exige fatura mínima de R$ 10 mil', access: 'aberto',
    notes: 'Chega a 4,5 (Brasil) e 5,2 (exterior) por dólar com o Santander Rewards.',
  },
  {
    id: 'sicredi-infinite', name: 'Sicredi Visa Infinite', bank: 'Sicredi', network: 'Visa Infinite',
    ptsBR: 3, ptsIntl: 3, program: 'Sicredi', annualFee: R(1500),
    waiver: { halfAtSpend: R(17000), fullAtSpend: R(25000) },
    lounge: 'ilimitado', loungeNote: 'Visa Airport Companion e LoungeKey; convidados ilimitados', access: 'relacionamento',
    requires: { income: R(10000) }, // virar cooperado é aberto; o cartão pede renda alta
    notes: 'Anuidade varia por cooperativa; precisa ser associado.',
  },
  {
    id: 'unicred-impar', name: 'Unicred Visa Ímpar', bank: 'Unicred', network: 'Visa Infinite',
    ptsBR: 3.5, ptsIntl: 4.5, program: 'Unico', annualFee: R(3000),
    waiver: { fullAtSpend: R(40000), fullAtInvested: R(3000000) },
    lounge: 'ilimitado', loungeNote: 'Visa Airport Companion e LoungeKey, ilimitado', access: 'relacionamento',
    requires: { income: R(10000) }, // virar cooperado é aberto; o cartão pede renda alta
    notes: 'Cartão de metal; precisa ser cooperado.',
  },
  {
    id: 'banescard-absoluto', name: 'Banescard Absoluto', bank: 'Banestes', network: 'Visa Infinite',
    ptsBR: 4.2, ptsIntl: 5, program: 'Banestes', annualFee: R(1800),
    waiver: { halfAtSpend: R(12500), fullAtSpend: R(25000), fullAtInvested: R(5000000) },
    lounge: 'ilimitado', loungeNote: 'Visa Airport Companion e LoungeKey, ilimitado', access: 'aberto',
    notes: 'Banco regional (Espírito Santo).',
  },
  {
    id: 'bradesco-aeternum', name: 'Bradesco Aeternum', bank: 'Bradesco', network: 'Visa Infinite',
    ptsBR: 4, ptsIntl: 7, program: 'Livelo', annualFee: R(2112),
    lounge: 'ilimitado', loungeNote: 'Visa Airport Companion e salas Bradesco', access: 'relacionamento', requires: { invested: R(5000000) },
    notes: 'Segmento Private: exige cerca de R$ 5 milhões investidos.',
  },
  {
    id: 'btg-ultrablue', name: 'BTG Ultra Blue', bank: 'BTG Pactual', network: 'Mastercard Black',
    ptsBR: 3, ptsIntl: 3.5, program: 'BTG', annualFee: R(4800),
    waiver: { fullAtInvested: R(400000) },
    lounge: 'ilimitado', loungeNote: 'DragonPass e LoungeKey, ilimitado', access: 'relacionamento',
    requires: { invested: R(400000) },
    notes: 'Para clientes de alta renda do BTG; consideramos R$ 400 mil investidos (o valor que isenta a anuidade).',
  },
  {
    id: 'revolut-ultra', name: 'Revolut Ultra', bank: 'Revolut', network: 'Outra',
    ptsBR: 3, ptsIntl: 3, program: 'Revolut', annualFee: R(3000),
    waiver: { fullAtSpend: R(30000) },
    lounge: 'ilimitado', loungeNote: 'LoungeKey, ilimitado (pelo app)', access: 'aberto',
    requires: {},
    notes: 'A anuidade é o plano Ultra do app; não pede renda mínima.',
  },
  {
    id: 'itau-the-one', name: 'Itaú The One Personnalité', bank: 'Itaú', network: 'Mastercard Black',
    ptsBR: 3, ptsIntl: 3.5, program: 'Itaú (pontos)', annualFee: R(4000),
    waiver: { halfAtSpend: R(30000), fullAtSpend: R(60000) },
    lounge: 'ilimitado', loungeNote: 'LoungeKey ilimitado e salas Mastercard Black; 12 convidados', access: 'relacionamento',
    requires: { income: R(15000), invested: R(150000) },
    notes: 'Para clientes Personnalité (renda a partir de R$ 15 mil ou R$ 150 mil investidos).',
  },
  {
    id: 'itau-legend', name: 'Itaú Mastercard World Legend', bank: 'Itaú', network: 'Mastercard World Legend',
    ptsBR: 4.5, ptsIntl: 5, program: 'Itaú (pontos)', annualFee: R(4000),
    waiver: { fullAtSpend: R(40000) },
    lounge: 'ilimitado', loungeNote: 'LoungeKey e Sala VIP Mastercard Black (GRU)', access: 'relacionamento',
    requires: { income: R(15000), invested: R(150000) },
    notes: 'Personnalité; no Private pontua 5 (Brasil) e 7 (exterior), anuidade R$ 4.800.',
  },
  {
    id: 'sicoob-zenith', name: 'Sicoob Zenith', bank: 'Sicoob', network: 'Visa Infinite',
    ptsBR: 4, ptsIntl: 4, program: 'Sicoob', annualFee: R(1750),
    waiver: { halfAtSpend: R(18000), fullAtSpend: R(26000) },
    lounge: 'ilimitado', loungeNote: 'LoungeKey, ilimitado', access: 'relacionamento', requires: { income: R(50000), invested: R(500000), spend: R(30000) },
    notes: 'Acesso com fatura de R$ 30 mil/mês, R$ 500 mil investidos ou renda de R$ 50 mil.',
  },
  {
    id: 'inter-win', name: 'Inter Win Mastercard Black', bank: 'Inter', network: 'Mastercard Black',
    ptsBR: 2.5, ptsIntl: 2.5, program: 'Inter Loop', annualFee: 0,
    lounge: 'ilimitado', loungeNote: 'Priority Pass ilimitado e salas Inter; adicionais com acesso próprio', access: 'relacionamento',
    requires: { invested: R(1000000) },
    notes: 'Sem anuidade, só para o segmento Inter Win: exige R$ 1 milhão investido no Inter.',
  },
  {
    id: 'caixa-diners', name: 'Caixa Elo Diners', bank: 'Caixa', network: 'Elo Diners',
    ptsBR: 3, ptsIntl: 4, program: 'UAU Caixa', annualFee: R(1440),
    waiver: { fullAtSpend: R(10000) },
    lounge: 'limitado', loungeNote: '4 acessos Priority Pass por cartão', access: 'aberto',
  },
  {
    id: 'c6-carbon', name: 'C6 Carbon', bank: 'C6 Bank', network: 'Mastercard Black',
    ptsBR: 2.5, ptsIntl: 3.5, program: 'Átomos (transfere 1:1 para milhas)', annualFee: R(1176),
    waiver: { fullAtSpend: R(8000), fullAtInvested: R(50000) },
    lounge: 'limitado', loungeNote: 'DragonPass limitado (ilimitado com R$ 20 mil/mês ou R$ 1 milhão investido); Sala Mastercard GRU', access: 'aberto',
  },
  {
    id: 'c6-graphene', name: 'C6 Graphene World Legend', bank: 'C6 Bank', network: 'Mastercard World Legend',
    ptsBR: 4.5, ptsIntl: 4.5, program: 'Átomos (transfere 1:1 para milhas)', annualFee: R(3960),
    waiver: { fullAtInvested: R(5000000) },
    lounge: 'ilimitado', loungeNote: 'DragonPass, LoungeKey e salas Mastercard Black', access: 'relacionamento',
    requires: { income: R(30000), invested: R(1000000) },
    notes: 'Topo do C6: costuma sair para renda muito alta ou investimento alto no banco.',
  },
  {
    id: 'nubank-ultravioleta', name: 'Nubank Ultravioleta', bank: 'Nubank', network: 'Mastercard Black',
    ptsBR: 2.2, ptsIntl: 2.2, program: 'Nubank Rewards (ou 1,25% de cashback)', annualFee: R(1068),
    waiver: { fullAtSpend: R(8000), fullAtInvested: R(50000) },
    lounge: 'proprio', loungeNote: 'Sala Nubank Ultravioleta e Sala Mastercard (GRU)', access: 'aberto',
  },
  {
    id: 'xp-infinite', name: 'XP Visa Infinite Pontos', bank: 'XP', network: 'Visa Infinite',
    ptsBR: 2.2, ptsIntl: 3, program: 'XP (pontos não expiram)', annualFee: 0,
    lounge: 'limitado', loungeNote: 'DragonPass', access: 'relacionamento', requires: { invested: R(30000) },
    notes: 'Sem anuidade com R$ 30 mil investidos na XP; a pontuação sobe com condições.',
  },
  // Private: por convite. Ficam aqui para a IA conhecer, fora do ranking.
  {
    id: 'santander-private', name: 'Santander Visa Infinite Private', bank: 'Santander', network: 'Visa Infinite',
    ptsBR: 6, ptsIntl: 8, program: 'Esfera', annualFee: R(10000),
    lounge: 'ilimitado', loungeNote: 'Priority Pass, Visa Airport Companion e Visa Infinite Privilege', access: 'convite',
  },
  {
    id: 'itau-private', name: 'Itaú Private Visa Infinite', bank: 'Itaú', network: 'Visa Infinite',
    ptsBR: 5.5, ptsIntl: 8, program: 'Itaú Shop', annualFee: R(15000),
    lounge: 'ilimitado', loungeNote: 'Visa Airport Companion e Visa Infinite Privilege', access: 'convite',
  },
];
