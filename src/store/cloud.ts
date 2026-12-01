import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppState, Platform } from 'react-native';
import { create } from 'zustand';

import { decideSync, emptyState, hasLocalData, parseBackup, serializeBackup, today, type BackupSummary, type FinanceState, type SyncMeta } from '@/core';
import { CLOUD_ENABLED, supabase } from '@/lib/supabase';
import { useFinance } from '@/store/useFinance';

/**
 * Conta Monecont: login e sincronização.
 * Os dados ficam no aparelho (abre rápido e funciona sem internet) e uma cópia vai para a conta
 * a cada mudança. Ao abrir o app ou voltar para ele, baixa o que outro aparelho salvou.
 */

const META_KEY = 'monecont-sync';
/** Marca de "tem mudança deste aparelho que ainda não subiu" (sobrevive a fechar o app). */
const DIRTY_KEY = 'monecont-dirty';
const TABLE = 'monecont_data';
const PUSH_DELAY = 1500;

export type AuthStatus = 'disabled' | 'loading' | 'signedOut' | 'signedIn';
export type SyncStatus = 'idle' | 'syncing' | 'saved' | 'error';

export interface SyncConflict {
  remote: FinanceState;
  remoteSummary: BackupSummary;
  remoteUpdatedAt: string;
}

interface CloudState {
  status: AuthStatus;
  userId?: string;
  email?: string;
  /** Nome completo e apelido informados ao criar a conta (metadados do login). */
  fullName?: string;
  nickname?: string;
  /** Entrou pelo link de "esqueci a senha": precisa escolher uma senha nova. */
  recovering: boolean;
  sync: SyncStatus;
  lastSavedAt?: string;
  conflict: SyncConflict | null;
  /** A primeira sincronização depois do login terminou (ou falhou por falta de internet). */
  firstSyncDone: boolean;
}

export const useCloud = create<CloudState>(() => ({
  status: CLOUD_ENABLED ? 'loading' : 'disabled',
  recovering: false,
  sync: 'idle',
  conflict: null,
  firstSyncDone: false,
}));

let ready = false; // só envia depois da primeira sincronização (e sem conflito em aberto)
let applying = false; // trocando os dados pelos da nuvem: não reenviar
let timer: ReturnType<typeof setTimeout> | null = null;
let changeSeq = 0; // conta as mudanças locais: diz se algo mudou enquanto falava com a nuvem

async function setDirty(on: boolean) {
  try {
    if (on) await AsyncStorage.setItem(DIRTY_KEY, '1');
    else await AsyncStorage.removeItem(DIRTY_KEY);
  } catch {
    // sem armazenamento: segue só com a memória
  }
}

async function isDirty(): Promise<boolean> {
  try {
    return (await AsyncStorage.getItem(DIRTY_KEY)) === '1';
  } catch {
    return false;
  }
}

async function readMeta(): Promise<SyncMeta | null> {
  try {
    const raw = await AsyncStorage.getItem(META_KEY);
    return raw ? (JSON.parse(raw) as SyncMeta) : null;
  } catch {
    return null;
  }
}

async function writeMeta(meta: SyncMeta | null) {
  if (meta) await AsyncStorage.setItem(META_KEY, JSON.stringify(meta));
  else await AsyncStorage.removeItem(META_KEY);
}

async function fetchRemote(userId: string): Promise<{ state: FinanceState; summary: BackupSummary; updatedAt: string } | null> {
  const { data, error } = await supabase!.from(TABLE).select('data, updated_at').eq('user_id', userId).maybeSingle();
  if (error) throw error;
  if (!data) return null;
  const parsed = parseBackup(JSON.stringify(data.data), today());
  if (!parsed.ok) throw new Error(parsed.error);
  return { state: parsed.state, summary: parsed.summary, updatedAt: data.updated_at as string };
}

async function pushNow(userId: string, force = false) {
  const s = useFinance.getState();
  const seq = changeSeq;
  useCloud.setState({ sync: 'syncing' });
  try {
    if (!force) {
      // Outro aparelho salvou depois da última vez que este viu a conta: não sobrescreve, pergunta.
      const meta = await readMeta();
      const { data: cur, error: curErr } = await supabase!.from(TABLE).select('updated_at').eq('user_id', userId).maybeSingle();
      if (curErr) throw curErr;
      const seen = meta?.userId === userId ? meta.remoteUpdatedAt : null;
      if (cur && (!seen || (cur.updated_at as string) > seen)) {
        const remote = await fetchRemote(userId);
        if (remote) {
          ready = false;
          useCloud.setState({ conflict: { remote: remote.state, remoteSummary: remote.summary, remoteUpdatedAt: remote.updatedAt }, sync: 'idle' });
          return;
        }
      }
    }
    const payload = JSON.parse(serializeBackup(s, new Date().toISOString()));
    const { data, error } = await supabase!
      .from(TABLE)
      .upsert({ user_id: userId, data: payload, app_version: '1' })
      .select('updated_at')
      .single();
    if (error) throw error;
    await writeMeta({ userId, remoteUpdatedAt: data.updated_at as string });
    if (seq === changeSeq) await setDirty(false);
    useCloud.setState({ sync: 'saved', lastSavedAt: data.updated_at as string });
  } catch {
    useCloud.setState({ sync: 'error' });
  }
}

// ---- envio automático ----


function schedulePush() {
  const { userId } = useCloud.getState();
  if (!ready || applying || !userId) return;
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => {
    timer = null;
    void pushNow(userId);
  }, PUSH_DELAY);
}

/** Envia já o que estiver pendente (ao sair do app ou da conta). */
export async function flushPush() {
  const { userId } = useCloud.getState();
  if (!timer || !userId) return;
  clearTimeout(timer);
  timer = null;
  await pushNow(userId);
}

const DATA_KEYS = ['profile', 'accounts', 'cards', 'categories', 'transactions', 'recurrences', 'plans', 'bills', 'goals', 'rules', 'imports', 'progress'] as const;

function applyRemote(state: FinanceState) {
  applying = true;
  useFinance.getState().restoreBackup(state);
  applying = false;
}

async function syncOnce(userId: string, opts: { allowAsk: boolean }) {
  useCloud.setState({ sync: 'syncing' });
  const seqAtStart = changeSeq;
  try {
    const [meta, remote, dirtyStored] = await Promise.all([readMeta(), fetchRemote(userId), isDirty()]);
    // Lançou algo enquanto a nuvem respondia, ou tem envio pendente: não troca os dados por cima.
    const localDirty = dirtyStored || changeSeq !== seqAtStart || !!timer;
    const decision = decideSync({
      userId,
      localHasData: hasLocalData(useFinance.getState()),
      meta,
      remote: remote ? { updatedAt: remote.updatedAt } : null,
      localDirty,
    });
    if (decision === 'ask' && (opts.allowAsk || localDirty) && remote) {
      ready = false;
      useCloud.setState({ conflict: { remote: remote.state, remoteSummary: remote.summary, remoteUpdatedAt: remote.updatedAt }, sync: 'idle', firstSyncDone: true });
      return;
    }
    if (decision === 'pull' && remote) {
      applyRemote(remote.state);
      await writeMeta({ userId, remoteUpdatedAt: remote.updatedAt });
      useCloud.setState({ sync: 'saved', lastSavedAt: remote.updatedAt });
    } else if (decision === 'reset') {
      applyRemote({ ...useFinance.getState(), ...emptyData() });
      await writeMeta({ userId, remoteUpdatedAt: null });
      await setDirty(false);
      useCloud.setState({ sync: 'idle' });
    } else if (decision === 'push') {
      await pushNow(userId);
    } else {
      if (!meta || meta.userId !== userId) await writeMeta({ userId, remoteUpdatedAt: remote?.updatedAt ?? null });
      useCloud.setState({ sync: remote ? 'saved' : 'idle', lastSavedAt: remote?.updatedAt });
    }
    ready = true;
    useCloud.setState({ firstSyncDone: true });
  } catch {
    // Sem internet: segue com os dados do aparelho e tenta de novo na próxima abertura.
    // Só envia se este aparelho já sincronizou com esta conta antes (nunca sobrescreve a nuvem às cegas).
    ready = (await readMeta())?.userId === userId;
    useCloud.setState({ sync: 'error', firstSyncDone: true });
  }
}

function emptyData(): Partial<FinanceState> {
  const e = emptyState(today());
  return Object.fromEntries(DATA_KEYS.map((k) => [k, e[k]])) as Partial<FinanceState>;
}

/** A pessoa escolheu qual lado fica quando aparelho e conta tinham dados diferentes. */
export async function resolveConflict(keep: 'conta' | 'aparelho') {
  const { userId, conflict } = useCloud.getState();
  if (!userId || !conflict) return;
  if (keep === 'conta') {
    applyRemote(conflict.remote);
    await writeMeta({ userId, remoteUpdatedAt: conflict.remoteUpdatedAt });
    await setDirty(false);
    useCloud.setState({ conflict: null, sync: 'saved', lastSavedAt: conflict.remoteUpdatedAt });
  } else {
    useCloud.setState({ conflict: null });
    await pushNow(userId, true);
  }
  ready = true;
}

// ---- login ----

let started = false;

/** Liga o login e a sincronização. Chamar uma vez, na raiz do app. */
export function startCloud() {
  if (started || !supabase) return;
  started = true;

  supabase.auth.onAuthStateChange((event, session) => {
    const user = session?.user;
    if (event === 'PASSWORD_RECOVERY') useCloud.setState({ recovering: true });
    if (!user) {
      ready = false;
      useCloud.setState({ status: 'signedOut', userId: undefined, email: undefined, fullName: undefined, nickname: undefined, sync: 'idle', conflict: null, firstSyncDone: false });
      return;
    }
    const changed = useCloud.getState().userId !== user.id;
    const meta = (user.user_metadata ?? {}) as { full_name?: unknown; nickname?: unknown };
    useCloud.setState({
      status: 'signedIn',
      userId: user.id,
      email: user.email,
      fullName: typeof meta.full_name === 'string' ? meta.full_name : undefined,
      nickname: typeof meta.nickname === 'string' ? meta.nickname : undefined,
      ...(changed ? { firstSyncDone: false } : {}),
    });
    // Fora do callback: o Supabase pede para não chamar o banco dentro dele.
    if (changed) setTimeout(() => void syncOnce(user.id, { allowAsk: true }), 0);
  });

  useFinance.subscribe((s, prev) => {
    if (applying || !DATA_KEYS.some((k) => s[k] !== prev[k])) return;
    changeSeq++;
    if (useCloud.getState().userId) void setDirty(true);
    schedulePush();
  });

  const refresh = () => {
    const { userId, conflict } = useCloud.getState();
    if (userId && ready && !conflict && !timer) void syncOnce(userId, { allowAsk: false });
  };
  if (Platform.OS === 'web' && typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') void flushPush();
      else refresh();
    });
  } else {
    AppState.addEventListener('change', (st) => {
      if (st === 'active') refresh();
      else void flushPush();
    });
  }
}

// ---- ações da tela ----

export async function signOut() {
  await flushPush();
  ready = false;
  await supabase?.auth.signOut();
  applyRemote({ ...useFinance.getState(), ...emptyData() });
  await writeMeta(null);
  await setDirty(false);
}

/** Apaga o login e os dados da conta. Os dados do aparelho também saem. */
export async function deleteAccount() {
  if (!supabase) return;
  if (timer) clearTimeout(timer);
  timer = null;
  ready = false;
  // Antes de apagar, cancela a assinatura no Mercado Pago para o cartão não seguir sendo cobrado.
  // Sem assinatura (ou pagamento ainda não configurado), a função só responde e segue.
  const cancel = await supabase.functions.invoke('mp-cancelar', { body: {} }).catch(() => null);
  const cancelStatus = (cancel?.error as { context?: Response } | undefined)?.context?.status;
  if (cancelStatus === 502) throw new Error('Não deu para cancelar sua assinatura do Pro agora. Tente de novo em instantes antes de excluir a conta.');
  const { error } = await supabase.rpc('delete_my_account');
  if (error) throw error;
  await supabase.auth.signOut({ scope: 'local' });
  applyRemote({ ...useFinance.getState(), ...emptyData() });
  await writeMeta(null);
  await setDirty(false);
}
