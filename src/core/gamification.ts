import { listPayments } from './agenda';
import { actualIncome, historyMonths, projectTimeline } from './budget';
import { committedLimit, planLastMonth } from './cards';
import { addDays, monthOf, weekKey } from './dates';
import { reserveMonths } from './goals';
import { sum } from './money';
import type { FinanceState, ISODate } from './types';

// ------------------------------------------------------------ Índice Monecont

export interface ScoreComponent {
  id: 'reserva' | 'poupanca' | 'contas' | 'cartao' | 'constancia';
  label: string;
  points: number;
  max: number;
  hint: string;
}

export interface Score {
  total: number; // 0–1000
  components: ScoreComponent[];
  league: League;
}

export type League = 'Fundação' | 'Construção' | 'Crescimento' | 'Liberdade';

export function leagueFor(score: number): League {
  if (score >= 850) return 'Liberdade';
  if (score >= 650) return 'Crescimento';
  if (score >= 400) return 'Construção';
  return 'Fundação';
}

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

/**
 * Nota de saúde financeira de 0 a 1000. Cada parte mede um comportamento real:
 * reserva, quanto sobra da renda, contas em dia, uso do cartão e constância.
 */
export function computeScore(state: FinanceState, todayISO: ISODate): Score {
  const month = monthOf(todayISO);
  const components: ScoreComponent[] = [];

  const rm = reserveMonths(state, month);
  components.push({
    id: 'reserva',
    label: 'Reserva de emergência',
    max: 250,
    points: Math.round(250 * clamp01(rm / 6)),
    hint: rm >= 6 ? 'Reserva completa: 6 meses de custo de vida.' : `Sua reserva cobre ${rm.toFixed(1).replace('.', ',')} de 6 meses.`,
  });

  const [cur] = projectTimeline(state, month, { months: 1 });
  const saved = cur ? cur.balance + cur.goals : 0;
  const rate = cur && cur.income > 0 ? saved / cur.income : 0;
  components.push({
    id: 'poupanca',
    label: 'Quanto sobra da renda',
    max: 250,
    points: Math.round(250 * clamp01(rate / 0.2)),
    hint: `Previsão de guardar ${Math.round(Math.max(0, rate) * 100)}% da renda este mês. A meta é 20%.`,
  });

  const overdue = listPayments(state, todayISO).filter((p) => p.overdue).length;
  components.push({
    id: 'contas',
    label: 'Contas em dia',
    max: 200,
    points: Math.round(200 * clamp01(1 - overdue / 3)),
    hint: overdue ? `${overdue} conta(s) atrasada(s).` : 'Nenhuma conta atrasada.',
  });

  const ratios = state.cards.map((c) => committedLimit(state, c, todayISO).ratio);
  const worst = ratios.length ? Math.max(...ratios) : 0;
  components.push({
    id: 'cartao',
    label: 'Uso do cartão',
    max: 150,
    points: Math.round(150 * clamp01((0.9 - worst) / 0.6)),
    hint: ratios.length
      ? `${Math.round(worst * 100)}% do limite comprometido. Abaixo de 30% é o ideal.`
      : 'Sem cartões cadastrados.',
  });

  const weeks = lastWeeks(todayISO, 4);
  const organized = weeks.filter((w) => state.progress.organizedWeeks.includes(w)).length;
  components.push({
    id: 'constancia',
    label: 'Constância',
    max: 150,
    points: Math.round((150 * organized) / 4),
    hint: `${organized} de 4 semanas organizadas.`,
  });

  const total = sum(components.map((c) => c.points));
  return { total, components, league: leagueFor(total) };
}

export function lastWeeks(todayISO: ISODate, n: number): string[] {
  return Array.from({ length: n }, (_, i) => weekKey(addDays(todayISO, -7 * i)));
}

// ------------------------------------------------------------ Níveis e XP

/** XP acumulado para chegar ao nível n: 0, 100, 300, 600, 1000, 1500, 2100... */
export function xpForLevel(level: number): number {
  return 50 * level * (level - 1);
}

export function levelFromXp(xp: number) {
  let level = 1;
  while (xpForLevel(level + 1) <= xp) level++;
  const floor = xpForLevel(level);
  const next = xpForLevel(level + 1);
  return { level, current: xp - floor, needed: next - floor, progress: (xp - floor) / (next - floor) };
}

export const XP = {
  import: 30,
  review: 5,
  organizedWeek: 50,
  achievement: 100,
  goalContribution: 20,
  billPaid: 10,
} as const;

// ------------------------------------------------------------ Missões semanais

export interface Mission {
  id: string;
  title: string;
  description: string;
  xp: number;
  /** Progresso atual e alvo. */
  current: number;
  target: number;
  done: boolean;
  /** Missões de reflexão que a própria pessoa confirma. */
  manual?: boolean;
  route?: string;
}

/** Até 3 missões por semana, escolhidas pelo que mais ajuda agora. Nada de punição. */
export function weeklyMissions(state: FinanceState, todayISO: ISODate): Mission[] {
  const week = weekKey(todayISO);
  const weekStart = startOfWeek(todayISO);
  const all: Mission[] = [];

  const review = state.transactions.filter((t) => t.needsReview).length;
  if (review > 0) {
    all.push({
      id: 'revisar',
      title: `Revise ${review} transação(ões)`,
      description: 'Confirme as categorias que o app não teve certeza. Ele aprende com você.',
      xp: 40,
      current: 0,
      target: review,
      done: false,
      route: '/revisar',
    });
  }

  const pay = listPayments(state, todayISO).filter((p) => p.dueDate >= weekStart && p.dueDate <= addDays(weekStart, 6));
  if (pay.length) {
    const paid = pay.filter((p) => p.paid).length;
    all.push({
      id: 'contas_semana',
      title: 'Pague as contas da semana em dia',
      description: pay.map((p) => p.name).join(', '),
      xp: 60,
      current: paid,
      target: pay.length,
      done: paid === pay.length,
      route: '/contas',
    });
  }

  const activity = state.transactions.some((t) => t.source === 'manual' && t.date >= weekStart) ||
    state.imports.some((i) => i.importedAt.slice(0, 10) >= weekStart);
  all.push({
    id: 'registrar',
    title: 'Atualize seus gastos da semana',
    description: 'Lance pelo app ou importe o extrato. Leva 5 minutos.',
    xp: 40,
    current: activity ? 1 : 0,
    target: 1,
    done: activity,
    route: '/lancar',
  });

  if (!state.goals.some((g) => g.kind === 'reserva')) {
    all.push({
      id: 'criar_reserva',
      title: 'Crie sua reserva de emergência',
      description: 'O primeiro passo de qualquer plano: dinheiro guardado para imprevistos.',
      xp: 60,
      current: 0,
      target: 1,
      done: false,
      route: '/metas',
    });
  } else {
    const contributed = sum(
      state.goals.flatMap((g) => g.contributions.filter((c) => c.date >= weekStart).map((c) => c.amount)),
    );
    all.push({
      id: 'guardar',
      title: 'Guarde R$ 50 numa meta',
      description: 'Pague-se primeiro: separe antes de gastar.',
      xp: 40,
      current: Math.min(contributed, 5000),
      target: 5000,
      done: contributed >= 5000,
      route: '/metas',
    });
  }

  const subs = state.recurrences.filter((r) => r.active && r.categoryId === 'assinaturas');
  if (subs.length >= 2) {
    all.push({
      id: 'assinaturas',
      title: `Revise suas ${subs.length} assinaturas`,
      description: 'Você usou todas no último mês? Cancelar uma já é vitória.',
      xp: 40,
      current: 0,
      target: 1,
      done: false,
      manual: true,
      route: '/fixas',
    });
  }

  return all.slice(0, 3).map((m) => ({
    ...m,
    done: m.done || state.progress.completedMissions.includes(`${m.id}@${week}`),
  }));
}

export function missionKey(id: string, todayISO: ISODate): string {
  return `${id}@${weekKey(todayISO)}`;
}

function startOfWeek(todayISO: ISODate): ISODate {
  const d = new Date(Number(todayISO.slice(0, 4)), Number(todayISO.slice(5, 7)) - 1, Number(todayISO.slice(8, 10)));
  const offset = (d.getDay() + 6) % 7;
  return addDays(todayISO, -offset);
}

// ------------------------------------------------------------ Conquistas

export interface Achievement {
  id: string;
  title: string;
  description: string;
  icon: string;
  check: (s: FinanceState, todayISO: ISODate) => boolean;
}

export const ACHIEVEMENTS: Achievement[] = [
  {
    id: 'primeiro_extrato',
    title: 'Raio-X feito',
    description: 'Importou o primeiro extrato.',
    icon: 'document-text',
    check: (s) => s.imports.length > 0,
  },
  {
    id: 'fixas_mapeadas',
    title: 'Fixas no mapa',
    description: 'Cadastrou 5 despesas ou receitas fixas.',
    icon: 'map',
    check: (s) => s.recurrences.length >= 5,
  },
  {
    id: 'primeira_meta',
    title: 'Primeira meta',
    description: 'Criou uma meta com aporte mensal.',
    icon: 'flag',
    check: (s) => s.goals.some((g) => g.monthlyContribution > 0),
  },
  {
    id: 'mes_no_azul',
    title: '1º mês no azul',
    description: 'Fechou um mês com mais entradas que saídas.',
    icon: 'checkmark-circle',
    check: (s, today) => {
      const [last] = historyMonths(s, monthOf(today), 1);
      if (!last) return false;
      const out = Math.abs(
        sum(s.transactions.filter((t) => monthOf(t.date) === last && t.amount < 0 && s.categories.find((c) => c.id === t.categoryId)?.group !== 'movimentacao').map((t) => t.amount)),
      );
      const inn = actualIncome(s, last);
      return inn > 0 && inn > out;
    },
  },
  {
    id: 'reserva_1_mes',
    title: 'Reserva de 1 mês',
    description: 'Guardou o equivalente a 1 mês de custo de vida.',
    icon: 'shield-checkmark',
    check: (s, today) => reserveMonths(s, monthOf(today)) >= 1,
  },
  {
    id: 'reserva_completa',
    title: 'Reserva completa',
    description: '6 meses de custo de vida guardados.',
    icon: 'trophy',
    check: (s, today) => reserveMonths(s, monthOf(today)) >= 6,
  },
  {
    id: 'ultima_parcela',
    title: 'Última parcela',
    description: 'Quitou um parcelamento até o fim.',
    icon: 'lock-open',
    check: (s, today) => s.plans.some((p) => planLastMonth(p) < monthOf(today)),
  },
  {
    id: 'quatro_semanas',
    title: 'Ritmo de 4 semanas',
    description: 'Organizou as finanças 4 semanas seguidas.',
    icon: 'flame',
    check: (s, today) => lastWeeks(today, 4).every((w) => s.progress.organizedWeeks.includes(w)),
  },
];

/** Conquistas recém-desbloqueadas (ainda não registradas no progresso). */
export function newAchievements(state: FinanceState, todayISO: ISODate): Achievement[] {
  const have = new Set(state.progress.achievements.map((a) => a.id));
  return ACHIEVEMENTS.filter((a) => !have.has(a.id) && a.check(state, todayISO));
}
