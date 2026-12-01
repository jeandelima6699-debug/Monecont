import { Linking, Platform } from 'react-native';
import { create } from 'zustand';

import { isTrustedCheckoutUrl, type Billing, type Subscription, type SubscriptionStatus } from '@/core';
import { supabase } from '@/lib/supabase';

/**
 * Assinatura do Pro, lida do servidor. O app nunca grava quem é Pro: só lê a tabela
 * `subscriptions`, que o aviso do Mercado Pago atualiza.
 */
interface BillingState {
  sub: Subscription | null;
  /** Vagas de fundador ocupadas; null se não deu para saber. */
  foundersTaken: number | null;
  loaded: boolean;
}

export const useBilling = create<BillingState>(() => ({ sub: null, foundersTaken: null, loaded: false }));

export async function refreshBilling(): Promise<void> {
  if (!supabase) return;
  const [{ data: row }, { data: taken }] = await Promise.all([
    supabase.from('subscriptions').select('plan, founder, status, current_period_end, amount').maybeSingle(),
    supabase.rpc('founder_spots_taken'),
  ]);
  useBilling.setState({
    loaded: true,
    foundersTaken: typeof taken === 'number' ? taken : taken != null ? Number(taken) : null,
    sub: row
      ? {
          plan: row.plan as Billing,
          founder: !!row.founder,
          status: row.status as SubscriptionStatus,
          currentPeriodEnd: (row.current_period_end as string | null) ?? null,
          amount: row.amount as number,
        }
      : null,
  });
}

async function invoke(name: string, body: object): Promise<{ data?: { url?: string; ok?: boolean }; error?: string }> {
  if (!supabase) return { error: 'Entre na sua conta Monecont para assinar.' };
  const { data, error } = await supabase.functions.invoke(name, { body });
  if (error) {
    // A função devolve { error: "mensagem" } com o motivo em português.
    const ctx = (error as { context?: Response }).context;
    const msg = ctx && typeof ctx.json === 'function' ? await ctx.json().then((b: { error?: string }) => b?.error).catch(() => null) : null;
    return { error: msg ?? 'Não deu para falar com o servidor. Tente de novo.' };
  }
  return { data };
}

/** Abre o pagamento do Mercado Pago. Devolve uma mensagem de erro, ou null se abriu. */
export async function startCheckout(billing: Billing): Promise<string | null> {
  const r = await invoke('mp-assinar', { billing });
  if (r.error) return r.error;
  const url = r.data?.url;
  if (!url) return 'O Mercado Pago não devolveu o link de pagamento.';
  // Nunca segue um link que não seja do Mercado Pago, mesmo vindo do nosso servidor.
  if (!isTrustedCheckoutUrl(url)) return 'O link de pagamento parece estranho. Não abrimos por segurança.';
  if (Platform.OS === 'web' && typeof window !== 'undefined') window.location.href = url;
  else await Linking.openURL(url);
  return null;
}

export async function cancelSubscription(): Promise<string | null> {
  const r = await invoke('mp-cancelar', {});
  if (r.error) return r.error;
  await refreshBilling();
  return null;
}
