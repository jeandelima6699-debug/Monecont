import type { Cents } from './types';

/**
 * Planos do Monecont: preços e o que cada um libera.
 *
 * Quem decide se a pessoa é Pro é o servidor (assinatura confirmada pelo meio de pagamento),
 * nunca um campo editável no aparelho. Aqui fica só a regra: preço, economia do anual e
 * quais recursos pertencem a cada plano.
 */

export type PlanId = 'gratis' | 'pro';
export type Billing = 'mensal' | 'anual';

/** Preço aprovado em 01/12/2026: R$ 19,90 por mês ou R$ 179 por ano. */
export const PRO_PRICE: Record<Billing, Cents> = { mensal: 1990, anual: 17900 };

/**
 * Preço de fundador: os 100 primeiros assinantes pagam R$ 14,90 (ou R$ 119 no anual)
 * enquanto a assinatura continuar ativa. Quem conta as vagas é o servidor.
 */
export const FOUNDER_PRICE: Record<Billing, Cents> = { mensal: 1490, anual: 11900 };
export const FOUNDER_SPOTS = 100;

/**
 * Liga o botão "Assinar o Pro". Fica desligado até o Mercado Pago estar configurado e
 * testado com as contas de teste (credenciais, webhook e funções publicadas no Supabase).
 */
export const CHECKOUT_OPEN = false;

/** Vagas de fundador que ainda restam (nunca negativo). */
export function founderSpotsLeft(taken: number): number {
  return Math.max(0, FOUNDER_SPOTS - Math.max(0, Math.floor(taken)));
}

export interface Pricing {
  billing: Billing;
  /** Valor cobrado por ciclo (mês ou ano). */
  charged: Cents;
  /** Quanto sai por mês. */
  perMonth: Cents;
  /** Economia no ano comparado a pagar 12 meses no mensal. */
  yearlySavings: Cents;
  savingsPct: number;
}

export function proPricing(billing: Billing, founder = false): Pricing {
  const table = founder ? FOUNDER_PRICE : PRO_PRICE;
  const charged = table[billing];
  const yearMonthly = table.mensal * 12;
  if (billing === 'mensal') return { billing, charged, perMonth: charged, yearlySavings: 0, savingsPct: 0 };
  const yearlySavings = yearMonthly - charged;
  return { billing, charged, perMonth: Math.round(charged / 12), yearlySavings, savingsPct: yearlySavings / yearMonthly };
}

export type FeatureGroup = 'consultor' | 'cartoes' | 'rendimento' | 'automacao' | 'familia' | 'essencial';

export interface PlanFeature {
  id: string;
  title: string;
  body: string;
  icon: string;
  plan: PlanId;
  group: FeatureGroup;
  /** Já funciona no app ou ainda está sendo feito. */
  ready: boolean;
}

export const FEATURE_GROUPS: Record<FeatureGroup, string> = {
  essencial: 'O essencial',
  consultor: 'Consultor que conversa com você',
  cartoes: 'Cartões, pontos e viagens',
  rendimento: 'Dinheiro rendendo',
  automacao: 'Menos trabalho',
  familia: 'Família e relatórios',
};

export const FEATURES: PlanFeature[] = [
  // Grátis
  { id: 'lancamentos', plan: 'gratis', group: 'essencial', ready: true, icon: 'add-circle', title: 'Lançamentos, contas e cartões sem limite', body: 'Com o saldo de cada conta e a fatura de cada cartão.' },
  { id: 'agenda', plan: 'gratis', group: 'essencial', ready: true, icon: 'calendar', title: 'Fixas, contas a pagar e lembretes', body: 'O app avisa antes de vencer.' },
  { id: 'parcelas', plan: 'gratis', group: 'essencial', ready: true, icon: 'card', title: 'Parcelas e faturas futuras', body: 'Quanto do limite já está preso.' },
  { id: 'linha-do-tempo', plan: 'gratis', group: 'essencial', ready: true, icon: 'trending-up', title: 'Linha do tempo de 12 meses', body: 'Veja hoje o mês que vai apertar.' },
  { id: 'metas', plan: 'gratis', group: 'essencial', ready: true, icon: 'flag', title: 'Metas, Índice Monecont, missões e conquistas', body: 'Progresso por comportamento, nunca por gastar.' },
  { id: 'conselhos', plan: 'gratis', group: 'essencial', ready: true, icon: 'bulb', title: 'Conselhos do consultor e “Posso comprar?”', body: 'Plano do mês e diagnóstico por área.' },
  { id: 'conta', plan: 'gratis', group: 'essencial', ready: true, icon: 'sync', title: 'Conta Monecont no celular e no computador', body: 'Seus dados iguais nos dois, com backup.' },

  // Pro
  { id: 'chat', plan: 'pro', group: 'consultor', ready: false, icon: 'chatbubbles', title: 'Converse com o consultor', body: '“Posso trocar de carro em março?” Ele responde com os seus números.' },
  { id: 'score', plan: 'pro', group: 'consultor', ready: false, icon: 'speedometer', title: 'Plano para subir o seu score', body: 'O que pesa no seu score e as ações da semana para melhorar.' },
  { id: 'recap', plan: 'pro', group: 'consultor', ready: false, icon: 'sparkles', title: 'Retrospectiva do mês', body: 'Vitórias, onde escapou dinheiro e a missão do mês seguinte.' },
  { id: 'cartao-ideal', plan: 'pro', group: 'cartoes', ready: false, icon: 'airplane', title: 'Cartão ideal para o seu estilo de vida', body: 'Pelo que você gasta: quantas milhas por ano, se a anuidade se paga, salas VIP.' },
  { id: 'pontos', plan: 'pro', group: 'cartoes', ready: false, icon: 'diamond', title: 'Quanto valem seus pontos', body: 'Quando transferir para milhas e quando os pontos vão vencer.' },
  { id: 'reserva-cdi', plan: 'pro', group: 'rendimento', ready: false, icon: 'stats-chart', title: 'Sua reserva rende bem?', body: 'Comparação com o CDI e quanto você deixa na mesa por mês.' },
  { id: 'investir', plan: 'pro', group: 'rendimento', ready: false, icon: 'leaf', title: 'Plano de investimento por classe', body: 'Quanto e quando aportar, pelo seu perfil (educativo, sem indicar produto).' },
  { id: 'open-finance', plan: 'pro', group: 'automacao', ready: false, icon: 'git-network', title: 'Conexão automática com o banco', body: 'Lançamentos entram sozinhos pelo Open Finance.' },
  { id: 'pdf', plan: 'pro', group: 'automacao', ready: false, icon: 'document-text', title: 'Extrato e fatura em PDF', body: 'Manda o arquivo e o app lança tudo, sem duplicar.' },
  { id: 'dois', plan: 'pro', group: 'familia', ready: false, icon: 'people', title: 'Finanças a dois', body: 'Contas da casa divididas, cada um com a sua parte.' },
  { id: 'relatorios', plan: 'pro', group: 'familia', ready: false, icon: 'bar-chart', title: 'Relatórios avançados', body: 'Ano inteiro, por categoria e despesas para o Imposto de Renda.' },
];

export function hasFeature(plan: PlanId, featureId: string): boolean {
  const f = FEATURES.find((x) => x.id === featureId);
  if (!f) return false;
  return f.plan === 'gratis' || plan === 'pro';
}
