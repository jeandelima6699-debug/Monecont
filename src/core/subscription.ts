import type { Billing } from './plans';

/**
 * Assinatura do Pro, como o servidor guarda (tabela `subscriptions`, escrita só pelo aviso do
 * Mercado Pago). O app só lê e decide aqui se a pessoa está com o Pro liberado.
 */

export type SubscriptionStatus = 'pending' | 'authorized' | 'paused' | 'cancelled';

export interface Subscription {
  plan: Billing;
  founder: boolean;
  status: SubscriptionStatus;
  /** Até quando o que já foi pago vale (próxima cobrança). ISO com hora ou null. */
  currentPeriodEnd: string | null;
  /** Valor de cada cobrança, em centavos. */
  amount: number;
}

/** Dias de tolerância depois da data de cobrança (o cartão pode recusar e o MP tenta de novo). */
export const GRACE_DAYS = 3;

const DAY = 24 * 60 * 60 * 1000;

/**
 * Pro liberado quando:
 * - a assinatura está ativa (autorizada) e a cobrança não está atrasada além da tolerância; ou
 * - foi cancelada ou pausada, mas o período já pago ainda não acabou.
 */
export function isProActive(sub: Subscription | null | undefined, now: Date): boolean {
  if (!sub) return false;
  const end = sub.currentPeriodEnd ? new Date(sub.currentPeriodEnd).getTime() : null;
  if (sub.status === 'authorized') return end === null || now.getTime() <= end + GRACE_DAYS * DAY;
  if (sub.status === 'cancelled' || sub.status === 'paused') return end !== null && now.getTime() <= end;
  return false;
}

/** Frase curta para a tela de Planos. */
export function subscriptionSummary(sub: Subscription, now: Date): string {
  const end = sub.currentPeriodEnd ? new Date(sub.currentPeriodEnd) : null;
  const date = end ? end.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' }) : null;
  if (sub.status === 'pending') return 'Esperando a confirmação do pagamento.';
  if (sub.status === 'authorized') return date ? `Renova em ${date}.` : 'Assinatura ativa.';
  if (isProActive(sub, now)) return `Cancelada. O Pro continua até ${date}.`;
  return 'Assinatura encerrada.';
}
