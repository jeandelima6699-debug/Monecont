import { emptyState } from './state';
import type { FinanceState, ISODate } from './types';

/**
 * Backup completo dos dados em um arquivo JSON.
 * Serve para não perder nada se o navegador for limpo e para levar os dados de um aparelho
 * para outro enquanto a conta Monecont (sincronização) não existe.
 */
export const BACKUP_FORMAT = 'monecont-backup';
export const BACKUP_VERSION = 1;

export interface BackupFile {
  format: typeof BACKUP_FORMAT;
  version: number;
  exportedAt: string;
  data: FinanceState;
}

export interface BackupSummary {
  exportedAt: string;
  name: string;
  transactions: number;
  accounts: number;
  cards: number;
  goals: number;
}

export type BackupParseResult =
  | { ok: true; state: FinanceState; summary: BackupSummary }
  | { ok: false; error: string };

const ARRAY_KEYS = ['accounts', 'cards', 'categories', 'transactions', 'recurrences', 'plans', 'bills', 'goals', 'rules', 'imports'] as const;

/** Copia só os campos de dados (sem ações ou estado de tela que estejam no mesmo objeto). */
function pickData(s: FinanceState): FinanceState {
  return {
    profile: s.profile,
    accounts: s.accounts,
    cards: s.cards,
    categories: s.categories,
    transactions: s.transactions,
    recurrences: s.recurrences,
    plans: s.plans,
    bills: s.bills,
    goals: s.goals,
    rules: s.rules,
    imports: s.imports,
    progress: s.progress,
  };
}

export function serializeBackup(state: FinanceState, exportedAt: string): string {
  const file: BackupFile = { format: BACKUP_FORMAT, version: BACKUP_VERSION, exportedAt, data: pickData(state) };
  return JSON.stringify(file);
}

export function backupFileName(date: ISODate): string {
  return `monecont-backup-${date}.json`;
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/**
 * Lê e valida um arquivo de backup. Campos que faltarem (backup de versão mais antiga)
 * recebem o valor de um estado vazio, para o app nunca abrir com dados quebrados.
 */
export function parseBackup(text: string, todayISO: ISODate): BackupParseResult {
  let raw: unknown;
  try {
    raw = JSON.parse(text.replace(/^﻿/, ''));
  } catch {
    return { ok: false, error: 'Este arquivo não é um backup do Monecont (não é um JSON válido).' };
  }
  if (!isObject(raw) || raw.format !== BACKUP_FORMAT) {
    return { ok: false, error: 'Este arquivo não é um backup do Monecont.' };
  }
  if (typeof raw.version !== 'number' || raw.version > BACKUP_VERSION) {
    return { ok: false, error: 'Este backup foi feito numa versão mais nova do Monecont. Atualize o app e tente de novo.' };
  }
  const data = raw.data;
  if (!isObject(data) || !isObject(data.profile)) {
    return { ok: false, error: 'O backup está incompleto: faltam os dados do perfil.' };
  }
  for (const key of ARRAY_KEYS) {
    if (data[key] !== undefined && !Array.isArray(data[key])) {
      return { ok: false, error: `O backup está corrompido (campo "${key}").` };
    }
  }

  const base = emptyState(todayISO);
  const state: FinanceState = {
    ...base,
    ...(data as Partial<FinanceState>),
    profile: { ...base.profile, ...(data.profile as Partial<FinanceState['profile']>) },
    progress: { ...base.progress, ...(isObject(data.progress) ? (data.progress as Partial<FinanceState['progress']>) : {}) },
  };
  for (const key of ARRAY_KEYS) {
    if (!Array.isArray(state[key])) (state as unknown as Record<string, unknown>)[key] = base[key];
  }
  if (state.categories.length === 0) state.categories = base.categories;

  return {
    ok: true,
    state,
    summary: {
      exportedAt: typeof raw.exportedAt === 'string' ? raw.exportedAt : '',
      name: state.profile.name,
      transactions: state.transactions.length,
      accounts: state.accounts.length,
      cards: state.cards.length,
      goals: state.goals.length,
    },
  };
}
