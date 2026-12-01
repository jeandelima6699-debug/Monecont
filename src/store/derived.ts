import { useEffect, useMemo, useSyncExternalStore } from 'react';
import { AppState, Platform } from 'react-native';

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

// Data de hoje compartilhada pelo app. Vira sozinha à meia-noite e quando a pessoa volta
// para o app: aberto desde ontem, o "Ontem" e o Extrato não podem ficar um dia atrasados.
let current = today();
const listeners = new Set<() => void>();
let watching = false;

function refreshToday() {
  const now = today();
  if (now === current) return;
  current = now;
  listeners.forEach((l) => l());
}

function startWatching() {
  if (watching) return;
  watching = true;
  setInterval(refreshToday, 60_000);
  if (Platform.OS === 'web' && typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', refreshToday);
  } else {
    AppState.addEventListener('change', (st) => st === 'active' && refreshToday());
  }
}

function subscribeToday(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Data de hoje (`YYYY-MM-DD`), sempre atual. */
export function useToday() {
  useEffect(startWatching, []);
  return useSyncExternalStore(subscribeToday, () => current, () => current);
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
