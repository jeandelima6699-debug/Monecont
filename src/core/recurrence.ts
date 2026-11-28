import { categoryById } from './categories';
import { dayOf, monthDiff, monthOf } from './dates';
import { merchantKey, normalizeText, prettyName } from './text';
import type { Category, Cents, ID, MonthKey, Recurrence, Transaction } from './types';

export interface RecurrenceSuggestion {
  matchKey: string;
  name: string;
  kind: 'despesa' | 'receita';
  amount: Cents;
  dayOfMonth: number;
  categoryId: ID;
  variable: boolean;
  months: number;
  confidence: number;
  transactionIds: ID[];
  reason: 'padrao' | 'tipico';
}

const median = (v: number[]) => {
  const s = [...v].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : Math.round((s[m - 1] + s[m]) / 2);
};

/** Categorias que quase sempre são fixas: com um mês só de extrato já sugerimos. */
const TYPICALLY_FIXED = new Set(['moradia', 'assinaturas', 'telefone', 'academia', 'educacao', 'salario', 'contas_casa']);

/** Categorias de consumo do dia a dia: raramente são contas fixas, então a sugestão vem desmarcada. */
const RARELY_FIXED = new Set(['delivery', 'restaurantes', 'transporte', 'mercado', 'compras', 'lazer', 'outros']);

/**
 * Encontra despesas e receitas que se repetem todo mês.
 * Critérios: mesmo estabelecimento, valor parecido (±20%, ou ±40% para contas de consumo),
 * dia do mês parecido (±6 dias), presente em pelo menos 2 meses e em 2/3 dos meses do período.
 */
export function detectRecurrences(
  transactions: Transaction[],
  categories: Category[],
  existing: Recurrence[] = [],
): RecurrenceSuggestion[] {
  const known = new Set(existing.map((r) => r.matchKey));
  const usable = transactions.filter(
    (t) => !t.installment && !t.recurrenceId && categoryById(categories, t.categoryId).group !== 'movimentacao',
  );
  if (!usable.length) return [];
  const allMonths = [...new Set(usable.map((t) => monthOf(t.date)))].sort();
  const span = monthDiff(allMonths[0], allMonths[allMonths.length - 1]) + 1;

  const groups = new Map<string, Transaction[]>();
  for (const t of usable) {
    const key = `${t.amount < 0 ? 'D' : 'R'}:${merchantKey(t.description)}`;
    if (!merchantKey(t.description)) continue;
    groups.set(key, [...(groups.get(key) ?? []), t]);
  }

  const out: RecurrenceSuggestion[] = [];
  for (const [gk, items] of groups) {
    const matchKey = gk.slice(2);
    if (known.has(matchKey)) continue;
    const kind = gk[0] === 'D' ? 'despesa' : 'receita';
    const categoryId = mostCommon(items.map((t) => t.categoryId));
    const isUtility = categoryId === 'contas_casa' || categoryId === 'telefone';

    // Agrupa por mês pegando a maior ocorrência (evita que estornos atrapalhem).
    const byMonth = new Map<MonthKey, Transaction>();
    for (const t of items) {
      const m = monthOf(t.date);
      const prev = byMonth.get(m);
      if (!prev || Math.abs(t.amount) > Math.abs(prev.amount)) byMonth.set(m, t);
    }
    const perMonth = [...byMonth.values()];
    const maxPerMonth = Math.max(...[...countBy(items.map((t) => monthOf(t.date))).values()]);
    // Algo que aparece várias vezes no mês (mercado, uber) não é conta fixa.
    if (maxPerMonth > 2) continue;

    const amounts = perMonth.map((t) => Math.abs(t.amount));
    const med = median(amounts);
    const tolerance = isUtility ? 0.4 : 0.2;
    const consistentAmount = amounts.filter((a) => Math.abs(a - med) <= med * tolerance).length / amounts.length;
    const days = perMonth.map((t) => dayOf(t.date));
    const medDay = median(days);
    const consistentDay = days.filter((d) => Math.min(Math.abs(d - medDay), 31 - Math.abs(d - medDay)) <= 6).length / days.length;
    const variable = amounts.some((a) => Math.abs(a - med) > med * 0.05);
    const sign = kind === 'despesa' ? -1 : 1;

    if (perMonth.length >= 2) {
      const presence = perMonth.length / span;
      if (presence < 0.66 || consistentAmount < 0.7 || consistentDay < 0.7) continue;
      out.push({
        matchKey,
        name: prettyName(matchKey),
        kind,
        amount: sign * med,
        dayOfMonth: medDay,
        categoryId,
        variable,
        months: perMonth.length,
        confidence: Math.min(1, presence * consistentAmount * consistentDay) * (RARELY_FIXED.has(categoryId) ? 0.5 : 1),
        transactionIds: items.map((t) => t.id),
        reason: 'padrao',
      });
    } else if (TYPICALLY_FIXED.has(categoryId) && (kind === 'receita' ? categoryId === 'salario' : true)) {
      // Pouco histórico: sugerimos pelo tipo, com confiança menor.
      if (kind === 'receita' && !/SALARIO|PROVENTOS|FOLHA|REMUNERACAO/.test(normalizeText(items[0].description))) continue;
      out.push({
        matchKey,
        name: prettyName(matchKey),
        kind,
        amount: sign * med,
        dayOfMonth: medDay,
        categoryId,
        variable: isUtility,
        months: 1,
        confidence: 0.5,
        transactionIds: items.map((t) => t.id),
        reason: 'tipico',
      });
    }
  }
  return out.sort((a, b) => Math.abs(b.amount) - Math.abs(a.amount));
}

function countBy<T>(values: T[]): Map<T, number> {
  const m = new Map<T, number>();
  for (const v of values) m.set(v, (m.get(v) ?? 0) + 1);
  return m;
}

function mostCommon<T>(values: T[]): T {
  let best = values[0];
  let n = 0;
  for (const [v, c] of countBy(values)) if (c > n) [best, n] = [v, c];
  return best;
}

/**
 * Liga uma transação à recorrência do mesmo estabelecimento.
 * Receitas também se ligam pela categoria e valor parecido (±25%): o "Salário" cadastrado à mão
 * reconhece o "PAGTO SALARIO ACME LTDA" do extrato, sem virar uma segunda renda.
 */
export function matchRecurrence(
  t: Pick<Transaction, 'description' | 'amount'> & { categoryId?: ID },
  recurrences: Recurrence[],
): Recurrence | undefined {
  const key = merchantKey(t.description);
  const byKey = recurrences.find((r) => r.active && r.matchKey === key && Math.sign(r.amount) === Math.sign(t.amount));
  if (byKey || t.amount <= 0 || !t.categoryId) return byKey;
  const near = recurrences
    .filter((r) => r.active && r.kind === 'receita' && r.categoryId === t.categoryId && Math.abs(t.amount - r.amount) <= r.amount * 0.25)
    .sort((a, b) => Math.abs(t.amount - a.amount) - Math.abs(t.amount - b.amount));
  return near[0];
}

/** Reajuste: último valor pago bem acima do valor cadastrado. */
export function priceIncrease(r: Recurrence, transactions: Transaction[]): { from: Cents; to: Cents; pct: number } | null {
  if (r.variable || r.kind !== 'despesa') return null;
  const linked = transactions.filter((t) => t.recurrenceId === r.id).sort((a, b) => b.date.localeCompare(a.date));
  if (linked.length < 2) return null;
  const last = Math.abs(linked[0].amount);
  const prev = Math.abs(linked[1].amount);
  if (last <= prev * 1.03) return null;
  return { from: prev, to: last, pct: (last - prev) / prev };
}

/**
 * Transforma um lançamento em despesa/receita fixa ("repete todo mês").
 * O dia do mês vem da data do lançamento; o sinal do valor define se é receita ou despesa.
 */
export function recurrenceFromEntry(e: {
  description: string;
  amount: Cents;
  date: string;
  categoryId: ID;
  accountId?: ID;
  cardId?: ID;
}): Omit<Recurrence, 'id' | 'paidMonths'> {
  const kind = e.amount >= 0 ? 'receita' : 'despesa';
  return {
    name: e.description.trim(),
    kind,
    amount: e.amount,
    dayOfMonth: dayOf(e.date),
    categoryId: e.categoryId,
    matchKey: merchantKey(e.description),
    variable: false,
    active: true,
    accountId: e.cardId ? undefined : e.accountId,
    cardId: e.cardId,
    reminderDaysBefore: kind === 'despesa' ? 2 : 0,
  };
}
