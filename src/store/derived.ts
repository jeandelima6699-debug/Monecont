import { useMemo } from 'react';

import {
  computeScore,
  generateInsights,
  levelFromXp,
  listPayments,
  monthOf,
  monthStatus,
  today,
  type FinanceState,
} from '@/core';
import { useFinance } from './useFinance';

/** Data de hoje (fixa durante a sessão de renderização). */
export function useToday() {
  return useMemo(() => today(), []);
}

/** Estado completo do store (dados + ações). */
export function useStore() {
  return useFinance();
}

/** Números que aparecem em várias telas, calculados uma vez por mudança de dados. */
export function useOverview() {
  const s = useFinance();
  const todayISO = useToday();
  return useMemo(() => {
    const state = s as FinanceState;
    return {
      todayISO,
      month: monthOf(todayISO),
      status: monthStatus(state, todayISO),
      score: computeScore(state, todayISO),
      level: levelFromXp(state.progress.xp),
      payments: listPayments(state, todayISO),
      insights: generateInsights(state, todayISO),
    };
  }, [s, todayISO]);
}
