import { addDays, daysBetween, weekKey } from './dates';
import type { ChallengeRun, FinanceState, ID, ISODate, Medal } from './types';

/**
 * Desafios de 30 dias.
 *
 * Sem culpa: um deslize não zera nada. O desafio dura 30 dias corridos e, no fim, a pessoa
 * ganha um broche pelo que conseguiu (ouro, prata ou bronze). Dia com deslize só não conta.
 */

export interface ChallengeDef {
  id: string;
  title: string;
  description: string;
  icon: string;
  kind: 'sem_categoria' | 'guardar';
  /** sem_categoria: categorias que não podem aparecer. */
  categories?: ID[];
  /** Limites para cada medalha (dias limpos ou semanas com aporte). */
  tiers: Record<Medal, number>;
  /** Unidade mostrada no progresso. */
  unit: string;
  total: number;
}

export const CHALLENGE_DAYS = 30;

export const CHALLENGES: ChallengeDef[] = [
  {
    id: 'sem-delivery',
    title: '30 dias sem delivery',
    description: 'Cozinhe ou coma fora com calma. Cada dia sem pedir conta.',
    icon: 'fast-food',
    kind: 'sem_categoria',
    categories: ['delivery'],
    tiers: { ouro: 30, prata: 25, bronze: 20 },
    unit: 'dias sem delivery',
    total: 30,
  },
  {
    id: 'sem-impulso',
    title: '30 dias sem compras por impulso',
    description: 'Roupas, eletrônicos e mimos ficam para depois. Só o que já estava planejado.',
    icon: 'bag-handle',
    kind: 'sem_categoria',
    categories: ['compras'],
    tiers: { ouro: 30, prata: 25, bronze: 20 },
    unit: 'dias sem compras',
    total: 30,
  },
  {
    id: 'guardar-toda-semana',
    title: 'Guardar toda semana',
    description: 'Faça um aporte em qualquer meta em cada semana do desafio. Qualquer valor vale.',
    icon: 'wallet',
    kind: 'guardar',
    tiers: { ouro: 4, prata: 3, bronze: 2 },
    unit: 'semanas com aporte',
    total: 4,
  },
];

export interface ChallengeStatus {
  def: ChallengeDef;
  run: ChallengeRun;
  /** Dia atual do desafio (1 a 30). */
  day: number;
  /** Dias limpos (ou semanas com aporte) até agora. */
  score: number;
  /** Dias com deslize até agora. */
  slips: number;
  ended: boolean;
  /** Medalha garantida com o placar atual (no fim, a medalha final). */
  medal: Medal | null;
}

const MEDALS: Medal[] = ['ouro', 'prata', 'bronze'];

export function medalFor(def: ChallengeDef, score: number): Medal | null {
  return MEDALS.find((m) => score >= def.tiers[m]) ?? null;
}

export function challengeStatus(state: Pick<FinanceState, 'transactions' | 'goals'>, run: ChallengeRun, todayISO: ISODate): ChallengeStatus | null {
  const def = CHALLENGES.find((c) => c.id === run.id);
  if (!def) return null;
  const end = addDays(run.startedAt, CHALLENGE_DAYS - 1);
  const last = todayISO < end ? todayISO : end;
  const day = Math.min(CHALLENGE_DAYS, Math.max(1, daysBetween(run.startedAt, todayISO) + 1));
  const ended = todayISO > end;
  const inWindow = (d: ISODate) => d >= run.startedAt && d <= last;

  let score = 0;
  let slips = 0;
  if (def.kind === 'sem_categoria') {
    const bad = new Set(
      state.transactions.filter((t) => t.amount < 0 && def.categories!.includes(t.categoryId) && inWindow(t.date)).map((t) => t.date),
    );
    slips = bad.size;
    score = day - slips;
  } else {
    const weeks = new Set(state.goals.flatMap((g) => g.contributions.filter((c) => c.amount > 0 && inWindow(c.date)).map((c) => weekKey(c.date))));
    score = Math.min(def.total, weeks.size);
  }
  // Durante o desafio, "sem deslize até hoje" já garante a medalha que os dias restantes permitem.
  const medal = ended ? medalFor(def, score) : medalFor(def, def.kind === 'sem_categoria' ? CHALLENGE_DAYS - slips : score);
  return { def, run, day, score, slips, ended, medal };
}

/** XP de cada medalha. */
export const MEDAL_XP: Record<Medal, number> = { ouro: 150, prata: 100, bronze: 60 };

/** Desafios que terminaram e ainda não foram fechados (para dar o broche). */
export function challengesToFinish(state: Pick<FinanceState, 'transactions' | 'goals'>, runs: ChallengeRun[], todayISO: ISODate) {
  return runs
    .filter((r) => !r.finishedAt)
    .map((r) => challengeStatus(state, r, todayISO))
    .filter((s): s is ChallengeStatus => !!s && s.ended);
}
