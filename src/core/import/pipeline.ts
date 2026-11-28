import { categorize } from '../categories';
import { invoiceDueMonth, planFromImportedInstallment } from '../cards';
import { matchRecurrence, detectRecurrences, type RecurrenceSuggestion } from '../recurrence';
import { bestRecurrenceFor, sameBill } from '../reconcile';
import { detectInstallment, merchantKey, stripInstallment } from '../text';
import type { FinanceState, ID, ImportRecord, InstallmentPlan, MonthKey, Recurrence, Transaction } from '../types';
import { findManualMatch, fingerprintAll } from './dedup';
import type { ParsedStatement } from './parsers';

export type ImportTarget = { accountId: ID; cardId?: undefined } | { cardId: ID; accountId?: undefined };

export interface ImportPreview {
  record: ImportRecord;
  target: ImportTarget;
  newTransactions: Transaction[];
  newPlans: InstallmentPlan[];
  duplicates: number;
  matchedManual: number;
  needsReview: number;
  suggestions: RecurrenceSuggestion[];
  statementDueMonth?: MonthKey;
  warnings: string[];
}

/**
 * Prepara a importação sem alterar nada: classifica, remove duplicatas, liga parcelas e
 * recorrências e sugere despesas fixas. A pessoa revisa e depois chamamos `applyImport`.
 */
export function prepareImport(
  state: FinanceState,
  parsed: ParsedStatement,
  target: ImportTarget,
  fileName: string,
  newId: () => string,
  now: string = new Date().toISOString(),
): ImportPreview {
  const owner = target.cardId ? `card:${target.cardId}` : `acc:${target.accountId}`;
  const card = target.cardId ? state.cards.find((c) => c.id === target.cardId) : undefined;
  const existingFingerprints = new Set(state.transactions.map((t) => t.fingerprint));
  const ownerTx = state.transactions.filter((t) =>
    target.cardId ? t.cardId === target.cardId : t.accountId === target.accountId,
  );
  const usedManual = new Set<string>();
  const fps = fingerprintAll(owner, parsed.transactions);
  const importId = newId();

  // Em fatura de cartão, todas as parcelas do arquivo vencem no mesmo mês: o da fatura.
  let statementDueMonth: MonthKey | undefined;
  if (card) {
    const plain = parsed.transactions.filter((t) => !detectInstallment(t.description) && t.amount < 0);
    const months = (plain.length ? plain : parsed.transactions).map((t) => invoiceDueMonth(card, t.date));
    statementDueMonth = modeOf(months);
  }

  const newTransactions: Transaction[] = [];
  const newPlans: InstallmentPlan[] = [];
  // Fixa que já tem pagamento no mês não recebe outro por semelhança de valor e dia.
  const taken = new Set(state.transactions.filter((t) => t.recurrenceId).map((t) => `${t.recurrenceId}|${t.date.slice(0, 7)}`));
  let duplicates = 0;
  let matchedManual = 0;

  parsed.transactions.forEach((p, i) => {
    if (existingFingerprints.has(fps[i])) {
      duplicates++;
      return;
    }
    const manual = findManualMatch(ownerTx, p, usedManual, state.recurrences);
    if (manual) {
      usedManual.add(manual.id);
      matchedManual++;
      duplicates++;
      return;
    }
    const guess = categorize(p.description, p.amount, state.rules);
    const tx: Transaction = {
      id: newId(),
      date: p.date,
      description: p.description,
      amount: p.amount,
      categoryId: guess.categoryId,
      accountId: target.accountId,
      cardId: target.cardId,
      source: 'importacao',
      fingerprint: fps[i],
      importId,
      needsReview: guess.confidence < 0.5 ? true : undefined,
    };

    const inst = card && p.amount < 0 ? detectInstallment(p.description) : null;
    if (card && inst && statementDueMonth) {
      const baseKey = merchantKey(stripInstallment(p.description));
      const plan =
        [...state.plans, ...newPlans].find(
          (pl) =>
            pl.cardId === card.id &&
            pl.total === inst.total &&
            pl.installmentAmount === p.amount &&
            merchantKey(pl.description) === baseKey,
        ) ??
        planFromImportedInstallment({
          id: newId(),
          cardId: card.id,
          description: stripInstallment(p.description),
          categoryId: guess.categoryId,
          amount: p.amount,
          number: inst.number,
          total: inst.total,
          dueMonth: statementDueMonth,
          createdAt: p.date,
        });
      if (!state.plans.includes(plan) && !newPlans.includes(plan)) newPlans.push(plan);
      tx.installment = { planId: plan.id, number: inst.number, total: inst.total };
    } else {
      // Pelo nome do estabelecimento ou, para fixa cadastrada à mão, pelo valor e dia parecidos.
      const rec = bestRecurrenceFor(tx, state.recurrences, state.categories, taken) ?? matchRecurrence(tx, state.recurrences);
      if (rec) {
        tx.recurrenceId = rec.id;
        taken.add(`${rec.id}|${tx.date.slice(0, 7)}`);
        if ((tx.categoryId === 'outros' || tx.categoryId === 'renda_extra') && tx.categoryId !== rec.categoryId) {
          tx.categoryId = rec.categoryId;
          tx.needsReview = undefined;
        }
      }
    }
    newTransactions.push(tx);
  });

  const suggestions = detectRecurrences(
    [...state.transactions, ...newTransactions],
    state.categories,
    state.recurrences,
  )
    .filter((s) => s.transactionIds.some((id) => newTransactions.some((t) => t.id === id)))
    // Não sugere de novo uma fixa que a pessoa já cadastrou com outro nome.
    .filter((s) => !state.recurrences.some((r) => sameBill(r, { ...r, ...s, id: '', active: true, paidMonths: [], reminderDaysBefore: 0, cardId: target.cardId })));

  const record: ImportRecord = {
    id: importId,
    fileName,
    format: parsed.format,
    importedAt: now,
    total: parsed.transactions.length,
    added: newTransactions.length,
    duplicates,
    periodStart: parsed.periodStart,
    periodEnd: parsed.periodEnd,
  };

  return {
    record,
    target,
    newTransactions,
    newPlans,
    duplicates,
    matchedManual,
    needsReview: newTransactions.filter((t) => t.needsReview).length,
    suggestions,
    statementDueMonth,
    warnings: parsed.warnings,
  };
}

/** Aplica a importação e cria as recorrências que a pessoa aceitou. */
export function applyImport(
  state: FinanceState,
  preview: ImportPreview,
  accepted: RecurrenceSuggestion[],
  newId: () => string,
): FinanceState {
  const created: Recurrence[] = accepted.map((s) => ({
    id: newId(),
    name: s.name,
    kind: s.kind,
    amount: s.amount,
    dayOfMonth: s.dayOfMonth,
    categoryId: s.categoryId,
    matchKey: s.matchKey,
    variable: s.variable,
    active: true,
    accountId: preview.target.accountId,
    cardId: preview.target.cardId,
    reminderDaysBefore: 2,
    paidMonths: [],
  }));
  const linkByTx = new Map<ID, ID>();
  accepted.forEach((s, i) => s.transactionIds.forEach((tid) => linkByTx.set(tid, created[i].id)));

  const relink = (t: Transaction): Transaction =>
    linkByTx.has(t.id) && !t.installment ? { ...t, recurrenceId: linkByTx.get(t.id) } : t;

  return {
    ...state,
    transactions: [...state.transactions.map(relink), ...preview.newTransactions.map(relink)].sort((a, b) =>
      b.date.localeCompare(a.date),
    ),
    plans: [...state.plans, ...preview.newPlans],
    recurrences: [...state.recurrences, ...created],
    imports: [preview.record, ...state.imports],
  };
}

function modeOf(values: string[]): string | undefined {
  const m = new Map<string, number>();
  for (const v of values) m.set(v, (m.get(v) ?? 0) + 1);
  let best: string | undefined;
  let n = 0;
  for (const [v, c] of m) if (c > n) [best, n] = [v, c];
  return best;
}
