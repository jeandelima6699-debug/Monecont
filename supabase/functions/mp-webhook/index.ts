// Recebe os avisos do Mercado Pago e atualiza a tabela `subscriptions`.
// Publicar SEM exigir login (o Mercado Pago não tem login do Supabase): --no-verify-jwt.
// A segurança vem da assinatura secreta (MP_WEBHOOK_SECRET), conferida em todo aviso.
import { toStatus, verifySignature } from '../_shared/billing.ts';
import { admin, json, mp, MP_WEBHOOK_SECRET } from '../_shared/supabase.ts';

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ ok: true });

  const url = new URL(req.url);
  const body = await req.json().catch(() => ({}));
  const dataId: string | null = url.searchParams.get('data.id') ?? (body?.data?.id != null ? String(body.data.id) : null);
  const type: string | null = url.searchParams.get('type') ?? body?.type ?? null;

  const valid = await verifySignature(MP_WEBHOOK_SECRET, req.headers.get('x-signature'), req.headers.get('x-request-id'), dataId);
  if (!valid) return json({ error: 'assinatura inválida' }, 401);
  if (!dataId) return json({ ok: true });

  // Descobre de qual assinatura é o aviso.
  let preapprovalId: string | null = null;
  if (type === 'subscription_preapproval') preapprovalId = dataId;
  else if (type === 'subscription_authorized_payment') {
    const p = await mp(`/authorized_payments/${encodeURIComponent(dataId)}`);
    preapprovalId = p.ok ? (p.body?.preapproval_id ?? null) : null;
  }
  if (!preapprovalId) return json({ ok: true }); // outros avisos (ex.: payment) não mudam nada aqui

  const pre = await mp(`/preapproval/${encodeURIComponent(preapprovalId)}`);
  if (!pre.ok) {
    console.error('mp-webhook preapproval', pre.status, JSON.stringify(pre.body));
    return json({ error: 'falha ao consultar' }, 502); // o Mercado Pago tenta de novo
  }
  const status = toStatus(pre.body.status);
  const userId: string | undefined = pre.body.external_reference;
  if (!status || !userId) return json({ ok: true });

  const { data: row } = await admin
    .from('subscriptions')
    .select('founder, founder_since, current_period_end, mp_preapproval_id')
    .eq('user_id', userId)
    .maybeSingle();
  if (!row || row.mp_preapproval_id !== preapprovalId) return json({ ok: true }); // assinatura antiga ou de outro lugar

  const update: Record<string, unknown> = { status, updated_at: new Date().toISOString() };
  // A próxima cobrança é até quando o que já foi pago vale. Ao cancelar, mantém a data que já tinha.
  if (status === 'authorized' && pre.body.next_payment_date) update.current_period_end = pre.body.next_payment_date;
  if (status === 'authorized' && row.founder && !row.founder_since) update.founder_since = new Date().toISOString();

  const { error } = await admin.from('subscriptions').update(update).eq('user_id', userId);
  if (error) {
    console.error('mp-webhook update', error.message);
    return json({ error: 'falha ao salvar' }, 500);
  }
  return json({ ok: true });
});
