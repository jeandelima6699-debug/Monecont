import { invoiceDueMonth } from './cards';
import { DEFAULT_CATEGORIES } from './categories';
import { addDays, addMonths, dateInMonth, monthOf, weekKey } from './dates';
import { fingerprintManual } from './import/dedup';
import { merchantKey } from './text';
import type { FinanceState, ISODate, Recurrence, Transaction } from './types';

export function emptyState(todayISO: ISODate): FinanceState {
  return {
    profile: { name: '', objective: 'controle', budgetMode: 'simples', onboarded: false, createdAt: todayISO },
    accounts: [],
    cards: [],
    categories: DEFAULT_CATEGORIES,
    transactions: [],
    recurrences: [],
    plans: [],
    bills: [],
    goals: [],
    rules: [],
    imports: [],
    progress: { xp: 0, completedMissions: [], achievements: [], organizedWeeks: [] },
  };
}

/** Gerador pseudoaleatório determinístico (mesmos dados a cada execução). */
function rng(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

/**
 * Dados de exemplo: 3 meses de histórico + mês atual, para conhecer o app sem cadastrar nada.
 * Pessoa fictícia com renda de R$ 5.400 e objetivo de montar reserva.
 */
export function demoState(todayISO: ISODate, newId: () => string): FinanceState {
  const s = emptyState(todayISO);
  const rand = rng(42);
  const month = monthOf(todayISO);
  const acc = { id: newId(), name: 'Conta corrente', kind: 'corrente' as const, initialBalance: 182000 };
  const card = { id: newId(), name: 'Nubank', limit: 800000, closingDay: 28, dueDay: 5, color: '#7C4DDB', paidInvoices: [] as string[] };
  s.profile = { name: 'Rafa', objective: 'reserva', budgetMode: 'simples', onboarded: true, createdAt: addDays(todayISO, -95) };
  s.accounts = [acc];
  s.cards = [card];

  const rec = (r: Omit<Recurrence, 'id' | 'active' | 'paidMonths' | 'reminderDaysBefore' | 'matchKey'> & { matchKey?: string }): Recurrence => ({
    id: newId(),
    active: true,
    paidMonths: [],
    reminderDaysBefore: 2,
    matchKey: r.matchKey ?? merchantKey(r.name),
    ...r,
  });
  const salary = rec({ name: 'Salário', kind: 'receita', amount: 540000, dayOfMonth: 5, categoryId: 'salario', variable: false, matchKey: 'SALARIO ACME LTDA', accountId: acc.id });
  const rent = rec({ name: 'Aluguel', kind: 'despesa', amount: -165000, dayOfMonth: 10, categoryId: 'moradia', variable: false, matchKey: 'ALUGUEL', accountId: acc.id });
  const power = rec({ name: 'Conta de luz', kind: 'despesa', amount: -18200, dayOfMonth: 28, categoryId: 'contas_casa', variable: true, matchKey: 'ENEL SP', accountId: acc.id });
  const net = rec({ name: 'Internet', kind: 'despesa', amount: -9990, dayOfMonth: 15, categoryId: 'telefone', variable: false, matchKey: 'VIVO FIBRA', accountId: acc.id });
  const gym = rec({ name: 'Academia', kind: 'despesa', amount: -11990, dayOfMonth: 5, categoryId: 'academia', variable: false, matchKey: 'SMART FIT', accountId: acc.id });
  const netflix = rec({ name: 'Netflix', kind: 'despesa', amount: -5590, dayOfMonth: 12, categoryId: 'assinaturas', variable: false, matchKey: 'NETFLIX COM', cardId: card.id });
  const spotify = rec({ name: 'Spotify', kind: 'despesa', amount: -2190, dayOfMonth: 18, categoryId: 'assinaturas', variable: false, matchKey: 'SPOTIFY', cardId: card.id });
  const course = rec({ name: 'App de cursos', kind: 'despesa', amount: -3990, dayOfMonth: 20, categoryId: 'assinaturas', variable: false, matchKey: 'CURSOFLIX', cardId: card.id });
  s.recurrences = [salary, rent, power, net, gym, netflix, spotify, course];

  const tx: Transaction[] = [];
  const push = (date: ISODate, description: string, amount: number, categoryId: string, extra: Partial<Transaction> = {}) => {
    if (date > todayISO) return;
    const id = newId();
    tx.push({ id, date, description, amount, categoryId, source: 'manual', fingerprint: fingerprintManual('demo', id), accountId: acc.id, ...extra });
  };

  for (let i = 3; i >= 0; i--) {
    const m = addMonths(month, -i);
    push(dateInMonth(m, 5), 'PAGTO SALARIO ACME LTDA', 540000, 'salario', { recurrenceId: salary.id });
    push(dateInMonth(m, 10), 'ALUGUEL', -165000, 'moradia', { recurrenceId: rent.id });
    if (i > 0) push(dateInMonth(m, 28), 'ENEL SP', -Math.round(16500 + rand() * 4000), 'contas_casa', { recurrenceId: power.id });
    push(dateInMonth(m, 15), 'VIVO FIBRA', -9990, 'telefone', { recurrenceId: net.id });
    push(dateInMonth(m, 5), 'SMART FIT', -11990, 'academia', { recurrenceId: gym.id });
    const onCard = { accountId: undefined, cardId: card.id };
    push(dateInMonth(m, 12), 'NETFLIX.COM', -5590, 'assinaturas', { ...onCard, recurrenceId: netflix.id });
    push(dateInMonth(m, 18), 'SPOTIFY', -2190, 'assinaturas', { ...onCard, recurrenceId: spotify.id });
    push(dateInMonth(m, 20), 'CURSOFLIX', -3990, 'assinaturas', { ...onCard, recurrenceId: course.id });
    // Pagamento da fatura anterior sai da conta (movimentação, não conta como gasto).
    if (i < 3) push(dateInMonth(m, 5), 'PAGAMENTO FATURA NUBANK', -Math.round(180000 + rand() * 30000), 'fatura');

    for (const d of [3, 10, 17, 24]) push(dateInMonth(m, d), 'SUPERMERCADO DIA A DIA', -Math.round(16000 + rand() * 9000), 'mercado', onCard);
    const deliveries = i === 0 ? 8 : 4;
    for (let k = 0; k < deliveries; k++) push(dateInMonth(m, 2 + Math.floor(rand() * 25)), 'IFOOD *RESTAURANTE', -Math.round(3200 + rand() * 3000), 'delivery', onCard);
    for (let k = 0; k < 5; k++) push(dateInMonth(m, 1 + Math.floor(rand() * 27)), 'UBER *TRIP', -Math.round(1200 + rand() * 1600), 'transporte', onCard);
    push(dateInMonth(m, 8), 'POSTO IPIRANGA', -Math.round(15000 + rand() * 5000), 'transporte', onCard);
    push(dateInMonth(m, 14), 'DROGASIL', -Math.round(3000 + rand() * 4000), 'saude', onCard);
    push(dateInMonth(m, 21), 'CINEMARK', -Math.round(5000 + rand() * 2000), 'lazer', onCard);
    push(dateInMonth(m, 25), 'RESTAURANTE SABOR', -Math.round(7000 + rand() * 4000), 'restaurantes', onCard);
  }
  s.transactions = tx.sort((a, b) => b.date.localeCompare(a.date));

  const due = invoiceDueMonth(card, todayISO);
  const plan = (description: string, categoryId: string, amount: number, total: number, number: number) => ({
    id: newId(),
    cardId: card.id,
    description,
    categoryId,
    installmentAmount: -amount,
    total,
    firstDueMonth: addMonths(due, -(number - 1)),
    purchaseTotal: amount * total,
    createdAt: addDays(todayISO, -30 * number),
  });
  s.plans = [
    plan('Geladeira', 'compras', 28900, 10, 7),
    plan('Curso online', 'educacao', 15000, 6, 2),
    plan('Tênis', 'compras', 11245, 4, 3),
    plan('Passagem aérea', 'viagem', 23600, 5, 1),
  ];

  s.bills = [
    {
      id: newId(),
      name: 'IPVA',
      amount: -112000,
      dueDate: dateInMonth(addMonths(month, 2), 20),
      categoryId: 'impostos',
      paid: false,
      reminderDaysBefore: 5,
    },
  ];

  s.goals = [
    {
      id: newId(),
      name: 'Reserva de emergência',
      kind: 'reserva',
      target: 1800000,
      saved: 738000,
      monthlyContribution: 50000,
      createdAt: addDays(todayISO, -95),
      contributions: [{ date: addDays(todayISO, -2), amount: 5000 }],
    },
    {
      id: newId(),
      name: 'Viagem Nordeste',
      kind: 'viagem',
      target: 400000,
      saved: 88000,
      monthlyContribution: 15000,
      deadline: addMonths(month, 7),
      createdAt: addDays(todayISO, -60),
      contributions: [],
    },
  ];

  s.progress = {
    xp: 2340,
    completedMissions: [],
    achievements: [],
    organizedWeeks: [weekKey(addDays(todayISO, -7)), weekKey(addDays(todayISO, -14)), weekKey(addDays(todayISO, -21))],
  };
  return s;
}
