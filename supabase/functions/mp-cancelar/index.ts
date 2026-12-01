// Cancela a assinatura de quem está logado. O Pro continua até o fim do período já pago.
import { admin, callerFrom, cors, json, mp } from '../_shared/supabase.ts';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: 'Método não permitido.' }, 405);

  const user = await callerFrom(req);
  if (!user) return json({ error: 'Entre na sua conta.' }, 401);

  const { data: row } = await admin.from('subscriptions').select('mp_preapproval_id, status').eq('user_id', user.id).maybeSingle();
  if (!row?.mp_preapproval_id || row.status === 'cancelled') return json({ ok: true });

  const r = await mp(`/preapproval/${encodeURIComponent(row.mp_preapproval_id)}`, { method: 'PUT', body: JSON.stringify({ status: 'cancelled' }) });
  if (!r.ok) {
    console.error('mp-cancelar', r.status, JSON.stringify(r.body));
    return json({ error: 'Não deu para cancelar agora. Tente de novo em instantes.' }, 502);
  }
  await admin.from('subscriptions').update({ status: 'cancelled', updated_at: new Date().toISOString() }).eq('user_id', user.id);
  return json({ ok: true });
});
