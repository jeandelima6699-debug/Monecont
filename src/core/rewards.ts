import type { Progress } from './types';

/**
 * Pro ganho por comportamento e por convite.
 *
 * - Cada 4 semanas organizadas (não precisam ser seguidas: sem culpa) valem 7 dias de Pro.
 * - Cada amigo que cria a conta e confirma o e-mail com o seu convite vale 30 dias de Pro.
 *
 * O saldo de dias é calculado aqui; quem libera o Pro de fato é o servidor (quando o Pro abrir),
 * que confere as semanas e os convites antes de aplicar.
 */

export const WEEKS_PER_REWARD = 4;
export const DAYS_PER_WEEKS_REWARD = 7;
export const DAYS_PER_REFERRAL = 30;

export interface ProDays {
  fromWeeks: number;
  fromReferrals: number;
  total: number;
  /** Semanas que faltam para os próximos 7 dias. */
  weeksToNext: number;
}

export function earnedProDays(progress: Pick<Progress, 'organizedWeeks'>, confirmedReferrals: number): ProDays {
  const weeks = new Set(progress.organizedWeeks).size;
  const fromWeeks = Math.floor(weeks / WEEKS_PER_REWARD) * DAYS_PER_WEEKS_REWARD;
  const fromReferrals = Math.max(0, confirmedReferrals) * DAYS_PER_REFERRAL;
  return { fromWeeks, fromReferrals, total: fromWeeks + fromReferrals, weeksToNext: WEEKS_PER_REWARD - (weeks % WEEKS_PER_REWARD) };
}

/** Código de convite: as 8 primeiras letras do id da conta (não expõe e-mail nem nome). */
export function inviteCode(userId: string): string {
  return userId.replace(/-/g, '').slice(0, 8).toLowerCase();
}

export function inviteLink(siteUrl: string, code: string): string {
  return `${siteUrl.replace(/\/$/, '')}/?convite=${encodeURIComponent(code)}`;
}

/** Aceita só códigos no formato gerado por `inviteCode`. */
export function validInviteCode(code: string | null | undefined): string | null {
  const c = (code ?? '').trim().toLowerCase();
  return /^[0-9a-f]{8}$/.test(c) ? c : null;
}
