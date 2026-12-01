import { listPayments } from './agenda';
import { isMovementTx, totalBalance } from './budget';
import { addDays, addMonths, dateInMonth, dayOf, daysBetween, daysInMonth, monthOf } from './dates';
import { sum } from './money';
import type { Cents, FinanceState, ISODate, MonthKey } from './types';

/**
 * Ponto de partida.
 *
 * Quem começa a se organizar no meio do mês não tem como contar o salário que já caiu
 * nem as contas que já pagou. Então o primeiro mês parte de hoje: o dinheiro que está
 * nas contas agora, mais o que ainda vai entrar, menos o que ainda vai vencer e o
 * aporte das metas. O que sobra é o livre até o fim do período, e dá um valor por dia.
 * O período vai até o fim do mês, ou até a véspera do próximo salário quando não entra
 * mais nada no mês (quem começa dia 28 com salário dia 5 precisa chegar até dia 4).
 * Depois disso, o app passa para o orçamento completo (renda do mês).
 */

export interface StartingPoint {
  /** Começou depois do dia 3 e o primeiro período (até o próximo salário) ainda não acabou. */
  active: boolean;
  startDate: ISODate;
  month: MonthKey;
  /** Último dia que o dinheiro de hoje precisa cobrir: fim do mês, ou véspera do próximo salário. */
  endDate: ISODate;
  /** O período vai até a véspera do próximo salário (não entra mais nada até lá). */
  untilIncome: boolean;
  /** Soma das contas hoje. */
  balanceNow: Cents;
  /** Receitas fixas que ainda vão cair até o fim do período. */
  incomeAhead: Cents;
  /** Fixas, contas avulsas e faturas que ainda vencem no período e não foram pagas. */
  billsAhead: Cents;
  /** Aporte das metas que falta fazer neste mês ("pague-se primeiro"). */
  goalsAhead: Cents;
  /** Livre para gastar até o fim do período (pode ser negativo). */
  free: Cents;
  /** Quanto dá por dia até o fim do período, contando o dia de hoje inteiro (zero se não sobra nada). */
  perDay: Cents;
  /** Dias até o fim do período, contando hoje. */
  daysLeft: number;
  /** Gasto do dia a dia lançado hoje. */
  spentToday: Cents;
}

/** Dia do início: o cadastro. */
export function startDateOf(state: Pick<FinanceState, 'profile'>): ISODate {
  return state.profile.createdAt;
}

function incomeRecurrences(state: FinanceState) {
  return state.recurrences.filter((r) => r.active && r.kind === 'receita');
}

/**
 * Fim do primeiro período. Se ainda entra renda no mês do início, o período vai até o fim
 * do mês. Se não entra mais nada (o salário caiu antes do cadastro), o dinheiro de hoje
 * precisa durar até a véspera do próximo salário, que pode ser no mês seguinte.
 */
function firstPeriodEnd(state: FinanceState, start: ISODate): { end: ISODate; untilIncome: boolean } {
  const startMonth = monthOf(start);
  const monthEnd = dateInMonth(startMonth, daysInMonth(startMonth));
  const incomes = incomeRecurrences(state);
  if (incomes.length === 0) return { end: monthEnd, untilIncome: false };
  const leftThisMonth = incomes.some((r) => dateInMonth(startMonth, r.dayOfMonth) >= start);
  if (leftThisMonth) return { end: monthEnd, untilIncome: false };
  const nextMonth = addMonths(startMonth, 1);
  const firstNext = incomes.map((r) => dateInMonth(nextMonth, r.dayOfMonth)).sort()[0];
  const end = addDays(firstNext, -1);
  return { end: end > monthEnd ? end : monthEnd, untilIncome: end > monthEnd };
}

export function startingPoint(state: FinanceState, todayISO: ISODate): StartingPoint {
  const start = startDateOf(state);
  const month = monthOf(todayISO);
  const startMonth = monthOf(start);
  const late = dayOf(start) > 3;
  const period = firstPeriodEnd(state, start);
  // Se o salário do mês seguinte caiu antes da data prevista, o período acaba ali.
  const incomeArrivedEarly =
    month !== startMonth &&
    state.transactions.some((t) => t.amount > 0 && monthOf(t.date) === month && incomeRecurrences(state).some((r) => r.id === t.recurrenceId));
  const active = late && todayISO >= start && todayISO <= period.end && !incomeArrivedEarly;

  const end = active ? period.end : dateInMonth(month, daysInMonth(month));
  // Só conta o que vence a partir do início: o que venceu antes provavelmente já foi pago.
  const from = active ? start : `${month}-01`;
  const billsAhead = sum(
    listPayments(state, todayISO, 1)
      .filter((p) => !p.paid && p.dueDate >= from && p.dueDate <= end)
      .map((p) => p.amount),
  );

  const incomeAhead = sum(
    incomeRecurrences(state).flatMap((r) =>
      [month, addMonths(month, 1)]
        .map((m) => ({ m, due: dateInMonth(m, r.dayOfMonth) }))
        .filter(({ m, due }) => {
          const received = state.transactions.some((t) => t.recurrenceId === r.id && monthOf(t.date) === m);
          return !received && due >= todayISO && due >= from && due <= end;
        })
        .map(() => r.amount),
    ),
  );

  // A meta é paga com a renda: no trecho do mês seguinte antes do salário, ela ainda não vence.
  const goalsAhead =
    active && month !== startMonth
      ? 0
      : sum(
          state.goals
            .filter((g) => g.saved < g.target)
            .map((g) => {
              const done = sum(g.contributions.filter((c) => monthOf(c.date) === month).map((c) => c.amount));
              return Math.max(0, g.monthlyContribution - done);
            }),
        );

  const balanceNow = totalBalance(state);
  const free = balanceNow + incomeAhead - billsAhead - goalsAhead;
  const daysLeft = daysBetween(todayISO, end) + 1;
  const spentToday = Math.abs(
    sum(state.transactions.filter((t) => t.date === todayISO && t.amount < 0 && !t.installment && !isMovementTx(state, t)).map((t) => t.amount)),
  );

  return {
    active,
    startDate: start,
    month,
    endDate: end,
    untilIncome: active && period.untilIncome,
    balanceNow,
    incomeAhead,
    billsAhead,
    goalsAhead,
    free,
    // O gasto de hoje volta para a conta do dia: o valor por dia não muda a cada lançamento de hoje.
    perDay: free + spentToday > 0 ? Math.floor((free + spentToday) / daysLeft) : 0,
    daysLeft,
    spentToday,
  };
}

/**
 * Jornada do hábito: os primeiros 30 dias.
 * Conta os dias com algum registro (nunca zera, nada de "perdeu a sequência").
 * Com 30 dias de dados o consultor passa a falar com os números reais da pessoa.
 */
export const JOURNEY_DAYS = 30;

export interface HabitJourney {
  /** Dia da jornada (1 = dia do cadastro). */
  day: number;
  /** Dias com pelo menos um registro desde o início. */
  loggedDays: number;
  /** Cada dia da jornada até hoje: registrou ou não. */
  calendar: { date: ISODate; logged: boolean }[];
  todayLogged: boolean;
  /** Passou dos 30 dias: a jornada acabou e o app já conhece a pessoa. */
  done: boolean;
  /** Próximo marco e o que ele destrava. */
  next: { days: number; reward: string } | null;
}

const MILESTONES: { days: number; reward: string }[] = [
  { days: 3, reward: 'o primeiro retrato de para onde vai seu dinheiro' },
  { days: 7, reward: 'o seu padrão da semana (que dia você mais gasta)' },
  { days: 14, reward: 'a sua média real de gasto por categoria' },
  { days: 30, reward: 'o plano do consultor feito com os seus números' },
];

export function habitJourney(state: FinanceState, todayISO: ISODate): HabitJourney {
  const start = startDateOf(state);
  const day = Math.max(1, daysBetween(start, todayISO) + 1);
  const logged = new Set(state.transactions.filter((t) => t.date >= start && t.date <= todayISO).map((t) => t.date));
  const calendar: { date: ISODate; logged: boolean }[] = [];
  const startDate = new Date(+start.slice(0, 4), +start.slice(5, 7) - 1, +start.slice(8, 10));
  for (let i = 0; i < Math.min(day, JOURNEY_DAYS); i++) {
    const d = new Date(startDate);
    d.setDate(d.getDate() + i);
    const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    calendar.push({ date: iso, logged: logged.has(iso) });
  }
  const loggedDays = calendar.filter((c) => c.logged).length;
  return {
    day,
    loggedDays,
    calendar,
    todayLogged: logged.has(todayISO),
    done: day > JOURNEY_DAYS,
    next: MILESTONES.find((m) => loggedDays < m.days) ?? null,
  };
}
