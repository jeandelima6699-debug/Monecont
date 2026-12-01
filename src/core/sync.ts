import type { FinanceState } from './types';

/**
 * Sincronização com a conta Monecont.
 *
 * Os dados da pessoa viajam inteiros (o mesmo conteúdo do backup). Cada aparelho lembra
 * de quem são os dados locais e qual versão da nuvem ele viu por último. Com isso:
 * - aparelho novo baixa da nuvem;
 * - quem já usava o app sem conta sobe o que tem;
 * - outro aparelho mudou a nuvem: este baixa a versão nova;
 * - os dois lados têm dados que o app não sabe ligar: a pessoa escolhe qual fica.
 * Os dados de uma conta nunca sobem para outra conta.
 */

export interface SyncMeta {
  /** Dono dos dados guardados neste aparelho. */
  userId: string;
  /** `updated_at` da nuvem na última vez que este aparelho sincronizou. */
  remoteUpdatedAt: string | null;
}

export interface RemoteInfo {
  updatedAt: string;
}

export type SyncDecision =
  /** Nuvem vazia ou desatualizada: sobe o que está no aparelho. */
  | 'push'
  /** Baixa da nuvem e troca o que está no aparelho. */
  | 'pull'
  /** Os dois lados têm dados diferentes e o app não sabe qual vale: pergunta. */
  | 'ask'
  /** Dados de outra conta neste aparelho e nada na nuvem: começa do zero. */
  | 'reset'
  /** Tudo em dia. */
  | 'none';

/** O aparelho tem algo que valha guardar? */
export function hasLocalData(s: Pick<FinanceState, 'profile' | 'transactions' | 'accounts'>): boolean {
  return s.profile.onboarded || s.transactions.length > 0;
}

export function decideSync(args: {
  userId: string;
  localHasData: boolean;
  meta: SyncMeta | null;
  remote: RemoteInfo | null;
  /** Este aparelho tem mudanças que ainda não subiram (ex.: lançamento feito agora, envio que falhou). */
  localDirty?: boolean;
}): SyncDecision {
  const { userId, localHasData, meta, remote, localDirty } = args;
  const sameOwner = meta?.userId === userId;
  const otherOwner = !!meta && !sameOwner;

  if (!remote) {
    if (otherOwner) return localHasData ? 'reset' : 'none';
    return localHasData ? 'push' : 'none';
  }
  if (otherOwner || !localHasData) return 'pull';
  if (!sameOwner) return 'ask'; // primeira vez com conta neste aparelho e os dois lados com dados
  if (meta.remoteUpdatedAt === remote.updatedAt) return 'push';
  // A nuvem mudou desde a última vez: outro aparelho salvou depois.
  // Se este aparelho também tem mudança que não subiu, baixar apagaria o que a pessoa acabou de lançar: pergunta.
  if (!meta.remoteUpdatedAt || remote.updatedAt > meta.remoteUpdatedAt) return localDirty ? 'ask' : 'pull';
  return 'push';
}
