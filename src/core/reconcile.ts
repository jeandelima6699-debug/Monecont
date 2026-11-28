import { categoryById } from './categories';
import { dayOf, monthOf } from './dates';
import { merchantKey, similarity } from './text';
import type { Category, FinanceState, ID, Recurrence, Transaction } from './types';

/**
 * Fixas cadastradas à mão e extrato importado precisam conversar.
 *
 * Quem cadastra "Aluguel R$ 1.500 dia 5" e depois importa o extrato vê lá
 * "PIX ENVIADO JOAO SILVA 1.500,00" no dia 5. É o mesmo dinheiro: o lançamento do extrato
 * passa a ser o pagamento da fixa. Sem isso o valor conta duas vezes (como fixa e como
 * gasto do dia a dia), a fixa aparece "a pagar" e o "Paguei" cria uma cópia.
 */

/** Categorias de quem o app não sabe o que é: aceitam qualquer fixa de valor e dia parecidos. */
const LOOSE = new Set(['outros', 'renda_extra']);

/** Distância entre dois dias do mês, dando a volta (dia 30 e dia 2 estão a 3 dias). */
function dayDistance(a: number, b: number): number {
  const d = Math.abs(a - b);
  return Math.min(d, 31 - d);
}

function tolerance(r: Recurrence): number {
  return r.variable ? 0.4 : 0.1;
}

/**
 * Quanto um lançamento parece ser o pagamento desta fixa (0 = não é).
 * Mesmo estabelecimento vale sempre. Sem o nome, precisa de valor parecido, dia parecido
 * e categoria compatível (a mesma, uma sem categoria, ou descrição parecida com o nome da fixa).
 */
export function recurrenceFit(r: Recurrence, t: Transaction, categories: Category[]): number {
  if (!r.active || t.installment) return 0;
  if (Math.sign(r.amount) !== Math.sign(t.amount) || t.amount === 0) return 0;
  if (categoryById(categories, t.categoryId).group === 'movimentacao') return 0;
  if (r.cardId ? t.cardId !== r.cardId : !!t.cardId) return 0;
  const key = merchantKey(t.description);
  if (key && key === r.matchKey) return 1;

  const expected = Math.abs(r.amount);
  const diff = Math.abs(Math.abs(t.amount) - expected) / expected;
  if (diff > tolerance(r)) return 0;
  const days = dayDistance(dayOf(t.date), r.dayOfMonth);
  if (days > 5) return 0;
  const sameCat = t.categoryId === r.categoryId;
  const sim = Math.max(similarity(r.name, t.description), similarity(r.matchKey, t.description));
  if (!sameCat && !LOOSE.has(t.categoryId) && sim === 0) return 0;
  return Math.max(0.05, 0.6 + (sameCat ? 0.2 : 0) + sim * 0.2 - diff - days * 0.02);
}

/** Lançamento criado pelo botão "Paguei" (manual, com o nome da própria fixa). */
function isPaidButton(t: Transaction, recurrences: Recurrence[]): boolean {
  if (t.source !== 'manual' || !t.recurrenceId) return false;
  const r = recurrences.find((x) => x.id === t.recurrenceId);
  return !!r && t.description === r.name;
}

/**
 * Lançamentos já ligados, por fixa e mês: `${recId}|${YYYY-MM}`.
 * O "Paguei" não ocupa o mês: se o extrato trouxer o pagamento, ele é o de verdade.
 */
function linkedMonths(transactions: Transaction[], recurrences: Recurrence[]): Set<string> {
  return new Set(
    transactions.filter((t) => t.recurrenceId && !isPaidButton(t, recurrences)).map((t) => `${t.recurrenceId}|${monthOf(t.date)}`),
  );
}

/**
 * Melhor fixa para um lançamento. Pelo nome do estabelecimento liga sempre; por valor e dia,
 * só se a fixa ainda não tem pagamento naquele mês (uma fixa, um pagamento por mês).
 */
export function bestRecurrenceFor(
  t: Transaction,
  recurrences: Recurrence[],
  categories: Category[],
  taken: Set<string>,
): Recurrence | undefined {
  let best: Recurrence | undefined;
  let score = 0;
  for (const r of recurrences) {
    const fit = recurrenceFit(r, t, categories);
    if (!fit) continue;
    if (fit < 1 && taken.has(`${r.id}|${monthOf(t.date)}`)) continue;
    if (fit > score) [best, score] = [r, fit];
  }
  return best;
}

/** Liga o lançamento à fixa e, se ele estava sem categoria, herda a categoria da fixa. */
function linkTo(t: Transaction, r: Recurrence): Transaction {
  const loose = LOOSE.has(t.categoryId) && t.categoryId !== r.categoryId;
  return {
    ...t,
    recurrenceId: r.id,
    ...(loose ? { categoryId: r.categoryId, needsReview: undefined } : {}),
  };
}

/** Uma fixa "só cadastrada": nenhum lançamento traz o nome dela. */
function isNameOnly(r: Recurrence, transactions: Transaction[]): boolean {
  return !transactions.some((t) => merchantKey(t.description) === r.matchKey);
}

/** Duas fixas que são a mesma conta: mesmo tipo, valor e dia parecidos, categoria compatível. */
export function sameBill(a: Recurrence, b: Recurrence): boolean {
  if (a.kind !== b.kind || !a.active || !b.active) return false;
  if ((a.cardId ?? '') !== (b.cardId ?? '')) return false;
  if (a.matchKey === b.matchKey) return true;
  const tol = Math.max(tolerance(a), tolerance(b));
  const base = Math.max(Math.abs(a.amount), Math.abs(b.amount));
  if (Math.abs(Math.abs(a.amount) - Math.abs(b.amount)) > base * tol) return false;
  if (dayDistance(a.dayOfMonth, b.dayOfMonth) > 5) return false;
  return (
    a.categoryId === b.categoryId ||
    LOOSE.has(a.categoryId) ||
    LOOSE.has(b.categoryId) ||
    similarity(a.name, b.name) > 0
  );
}

export interface ReconcileResult {
  state: FinanceState;
  /** Fixas repetidas que viraram uma só. */
  merged: number;
  /** Lançamentos do extrato reconhecidos como pagamento de uma fixa. */
  linked: number;
  /** "Paguei" apagados porque o extrato já trouxe o mesmo pagamento. */
  removed: number;
}

/**
 * Arruma fixas e extrato depois de cadastrar uma fixa, importar um extrato ou abrir dados antigos.
 * Pode rodar quantas vezes quiser: o resultado não muda na segunda vez.
 *
 * 1. Junta fixas repetidas: a cadastrada à mão ("Internet") e a encontrada no extrato ("Claro").
 *    Fica o nome, a categoria e o lembrete que a pessoa escolheu; o reconhecimento vem do extrato.
 *    Duas fixas que já têm lançamentos próprios nunca são juntadas (duas mensalidades iguais são duas).
 * 2. Liga ao pagamento da fixa os lançamentos que ainda estão soltos.
 * 3. Apaga o "Paguei" do mês em que o extrato já trouxe o pagamento de verdade.
 */
export function reconcileRecurrences(state: FinanceState): ReconcileResult {
  let recurrences = [...state.recurrences];
  let transactions = state.transactions;
  const replaced = new Map<ID, ID>();
  let merged = 0;

  for (let i = 0; i < recurrences.length; i++) {
    for (let j = i + 1; j < recurrences.length; j++) {
      const a = recurrences[i];
      const b = recurrences[j];
      if (!sameBill(a, b)) continue;
      const aOnly = isNameOnly(a, transactions);
      const bOnly = isNameOnly(b, transactions);
      if (aOnly === bOnly && a.matchKey !== b.matchKey) continue;
      // A cadastrada à mão fica; a do extrato empresta o nome do estabelecimento.
      const [keep, drop] = aOnly || !bOnly ? [a, b] : [b, a];
      const kept: Recurrence = {
        ...keep,
        matchKey: isNameOnly(keep, transactions) ? drop.matchKey : keep.matchKey,
        paidMonths: [...new Set([...keep.paidMonths, ...drop.paidMonths])],
      };
      replaced.set(drop.id, keep.id);
      recurrences = recurrences.map((r) => (r.id === keep.id ? kept : r)).filter((r) => r.id !== drop.id);
      merged++;
      i = -1; // recomeça: a lista mudou
      break;
    }
  }
  if (replaced.size) {
    const follow = (id: ID): ID => (replaced.has(id) ? follow(replaced.get(id)!) : id);
    transactions = transactions.map((t) => (t.recurrenceId && replaced.has(t.recurrenceId) ? { ...t, recurrenceId: follow(t.recurrenceId) } : t));
  }

  // 2. Lançamentos soltos que são pagamento de uma fixa. Os mais antigos primeiro.
  const taken = linkedMonths(transactions, recurrences);
  let linked = 0;
  const order = [...transactions].sort((x, y) => x.date.localeCompare(y.date));
  const links = new Map<ID, Recurrence>();
  for (const t of order) {
    if (t.recurrenceId || t.installment) continue;
    const r = bestRecurrenceFor(t, recurrences, state.categories, taken);
    if (!r) continue;
    links.set(t.id, r);
    taken.add(`${r.id}|${monthOf(t.date)}`);
    linked++;
  }
  if (links.size) transactions = transactions.map((t) => (links.has(t.id) ? linkTo(t, links.get(t.id)!) : t));

  // 3. "Paguei" que ficou repetido com o extrato.
  const fromStatement = new Set(
    transactions.filter((t) => t.recurrenceId && t.source !== 'manual').map((t) => `${t.recurrenceId}|${monthOf(t.date)}`),
  );
  const before = transactions.length;
  transactions = transactions.filter(
    (t) => !(isPaidButton(t, recurrences) && fromStatement.has(`${t.recurrenceId}|${monthOf(t.date)}`)),
  );
  const removed = before - transactions.length;

  return {
    state: merged || linked || removed ? { ...state, recurrences, transactions } : state,
    merged,
    linked,
    removed,
  };
}
