// Cria a assinatura no Mercado Pago e devolve o link de pagamento.
// Chamada pelo app (com login). Quem decide preço e vaga de fundador é este servidor.
import { chargeFor, FOUNDER_SPOTS, isBilling, isFounder, preapprovalBody, tooSoon } from '../_shared/billing.ts';
import { admin, callerFrom, json, logError, mp, MP_ACCESS_TOKEN, preflight, SITE_URL } from '../_shared/supabase.ts';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return preflight(req);
  if (req.method !== 'POST') return json(req, { error: 'Método não permitido.' }, 405);
  if (!MP_ACCESS_TOKEN) return json(req, { error: 'Pagamento ainda não configurado.' }, 503);

  const user = await callerFrom(req);
  if (!user?.email) return json(req, { error: 'Entre na sua conta para assinar.' }, 401);
  if (!user.email_confirmed_at) return json(req, { error: 'Confirme seu e-mail antes de assinar.' }, 403);

  const { billing } = await req.json().catch(() => ({}));
  if (!isBilling(billing)) return json(req, { error: 'Escolha mensal ou anual.' }, 400);

  const { data: current } = await admin.from('subscriptions').select('status, founder_since, updated_at').eq('user_id', user.id).maybeSingle();
  if (current?.status === 'authorized') return json(req, { error: 'Você já é Pro.' }, 409);
  // Um link por minuto: impede alguém de usar a conta para encher a API do Mercado Pago.
  if (tooSoon(current?.status, current?.updated_at, Date.now())) {
    return json(req, { error: 'Você acabou de pedir um link. Espere um minuto e tente de novo.' }, 429);
  }

  const { count } = await admin.from('subscriptions').select('user_id', { count: 'exact', head: true }).not('founder_since', 'is', null);
  const founder = isFounder(!!current?.founder_since, count ?? FOUNDER_SPOTS);

  const r = await mp('/preapproval', {
    method: 'POST',
    headers: { 'X-Idempotency-Key': crypto.randomUUID() },
    body: JSON.stringify(preapprovalBody({ billing, founder, userId: user.id, email: user.email, siteUrl: SITE_URL })),
  });
  if (!r.ok || !r.body?.init_point) {
    logError('mp-assinar', r.status, r.body);
    return json(req, { error: 'O Mercado Pago não respondeu. Tente de novo em instantes.' }, 502);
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
    logError('mp-assinar upsert', error.code ?? 'db');
    return json(req, { error: 'Não deu para registrar a assinatura. Tente de novo.' }, 500);
  }

  return json(req, { url: r.body.init_point });
});
