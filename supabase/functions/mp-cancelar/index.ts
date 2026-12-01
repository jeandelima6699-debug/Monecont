// Cancela a assinatura de quem está logado. O Pro continua até o fim do período já pago.
import { isSafeMpId } from '../_shared/billing.ts';
import { admin, callerFrom, json, logError, mp, preflight } from '../_shared/supabase.ts';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return preflight(req);
  if (req.method !== 'POST') return json(req, { error: 'Método não permitido.' }, 405);

  const user = await callerFrom(req);
  if (!user) return json(req, { error: 'Entre na sua conta.' }, 401);

  const { data: row } = await admin.from('subscriptions').select('mp_preapproval_id, status').eq('user_id', user.id).maybeSingle();
  if (!row?.mp_preapproval_id || row.status === 'cancelled') return json(req, { ok: true });
  if (!isSafeMpId(row.mp_preapproval_id)) {
    logError('mp-cancelar id', 'invalido');
    return json(req, { error: 'Não deu para cancelar agora. Tente de novo em instantes.' }, 502);
  }

  const r = await mp(`/preapproval/${row.mp_preapproval_id}`, { method: 'PUT', body: JSON.stringify({ status: 'cancelled' }) });
  if (!r.ok) {
    logError('mp-cancelar', r.status, r.body);
    return json(req, { error: 'Não deu para cancelar agora. Tente de novo em instantes.' }, 502);
  }
  await admin.from('subscriptions').update({ status: 'cancelled', updated_at: new Date().toISOString() }).eq('user_id', user.id);
  return json(req, { ok: true });
});
