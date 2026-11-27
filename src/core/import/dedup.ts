import { categorize } from '../categories';
import { daysBetween } from '../dates';
import { merchantKey, normalizeText, similarity } from '../text';
import type { Cents, ISODate, Recurrence, Transaction } from '../types';

export interface FingerprintInput {
  date: ISODate;
  amount: Cents;
  description: string;
  externalId?: string;
}

/**
 * Impressão digital de uma transação dentro de uma conta/cartão.
 * Linhas idênticas no mesmo arquivo (dois cafés iguais no mesmo dia) recebem um
 * índice de ocorrência, então reimportar o mesmo arquivo gera as mesmas impressões.
 */
export function fingerprintAll(owner: string, items: FingerprintInput[]): string[] {
  const seen = new Map<string, number>();
  return items.map((t) => {
    if (t.externalId) return `${owner}|id:${t.externalId}`;
    const base = `${owner}|${t.date}|${t.amount}|${normalizeText(t.description)}`;
    const n = seen.get(base) ?? 0;
    seen.set(base, n + 1);
    return `${base}#${n}`;
  });
}

export function fingerprintManual(owner: string, id: string): string {
  return `${owner}|manual:${id}`;
}

/**
 * Procura um lançamento manual que seja a mesma coisa que a linha importada:
 * mesmo dono, mesmo valor, até 3 dias de diferença, e algum sinal de que é o mesmo gasto
 * (descrição parecida, mesma categoria ou mesmo dia). Um lançamento ligado a uma conta fixa
 * de outro estabelecimento nunca casa (ex.: Vivo e Claro com o mesmo valor).
 */
export function findManualMatch(
  candidates: Transaction[],
  item: { date: ISODate; amount: Cents; description: string },
  used: Set<string>,
  recurrences: Recurrence[] = [],
): Transaction | undefined {
  const key = merchantKey(item.description);
  const guessed = categorize(item.description, item.amount, []).categoryId;
  const options = candidates.filter((t) => {
    if (t.source !== 'manual' || used.has(t.id) || t.amount !== item.amount) return false;
    const days = Math.abs(daysBetween(t.date, item.date));
    if (days > 3) return false;
    const rec = t.recurrenceId ? recurrences.find((r) => r.id === t.recurrenceId) : undefined;
    if (rec && rec.matchKey !== key && similarity(rec.matchKey, item.description) === 0 && similarity(t.description, item.description) === 0) {
      return false;
    }
    return similarity(t.description, item.description) > 0 || t.categoryId === guessed || days <= 1;
  });
  if (options.length <= 1) return options[0];
  return options
    .map((t) => ({ t, score: similarity(t.description, item.description) - Math.abs(daysBetween(t.date, item.date)) * 0.1 }))
    .sort((a, b) => b.score - a.score)[0].t;
}
