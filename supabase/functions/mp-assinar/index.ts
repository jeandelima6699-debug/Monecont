// Cria a assinatura no Mercado Pago e devolve o link de pagamento.
// Chamada pelo app (com login). Quem decide preço e vaga de fundador é este servidor.
import { chargeFor, FOUNDER_SPOTS, isBilling, isFounder, preapprovalBody } from '../_shared/billing.ts';
import { admin, callerFrom, cors, json, mp, MP_ACCESS_TOKEN, SITE_URL } from '../_shared/supabase.ts';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: 'Método não permitido.' }, 405);
  if (!MP_ACCESS_TOKEN) return json({ error: 'Pagamento ainda não configurado.' }, 503);

  const user = await callerFrom(req);
  if (!user?.email) return json({ error: 'Entre na sua conta para assinar.' }, 401);

  const { billing } = await req.json().catch(() => ({}));
  if (!isBilling(billing)) return json({ error: 'Escolha mensal ou anual.' }, 400);

  const { data: current } = await admin.from('subscriptions').select('status, founder_since, current_period_end').eq('user_id', user.id).maybeSingle();
  if (current?.status === 'authorized') return json({ error: 'Você já é Pro.' }, 409);

  const { count } = await admin.from('subscriptions').select('user_id', { count: 'exact', head: true }).not('founder_since', 'is', null);
  const founder = isFounder(!!current?.founder_since, count ?? FOUNDER_SPOTS);

  const r = await mp('/preapproval', {
    method: 'POST',
    headers: { 'X-Idempotency-Key': crypto.randomUUID() },
    body: JSON.stringify(preapprovalBody({ billing, founder, userId: user.id, email: user.email, siteUrl: SITE_URL })),
  });
  if (!r.ok || !r.body?.init_point) {
    console.error('mp-assinar', r.status, JSON.stringify(r.body));
    return json({ error: 'O Mercado Pago não respondeu. Tente de novo em instantes.' }, 502);
  }

  const { error } = await admin.from('subscriptions').upsert({
    user_id: user.id,
    mp_preapproval_id: r.body.id,
    plan: billing,
    founder,
    amount: chargeFor(billing, founder),
    status: 'pending',
    updated_at: new Date().toISOString(),
  });
  if (error) {
    console.error('mp-assinar upsert', error.message);
    return json({ error: 'Não deu para registrar a assinatura. Tente de novo.' }, 500);
  }

  return json({ url: r.body.init_point });
});
