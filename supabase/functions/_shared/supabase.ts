// Peças comuns das funções (Deno). Os segredos vêm do painel do Supabase: Edge Functions → Secrets.
import { createClient } from 'npm:@supabase/supabase-js@2';

import { allowedOrigin } from './billing.ts';

export const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
/** Chaves novas do Supabase vêm num JSON ({"default": "sb_..."}); as antigas ficam de reserva. */
function pickKey(jsonName: string, legacyName: string): string {
  try {
    const dict = JSON.parse(Deno.env.get(jsonName) ?? '{}') as Record<string, string>;
    const key = dict.default ?? Object.values(dict)[0];
    if (key) return key;
  } catch {
    // segue para a chave antiga
  }
  return Deno.env.get(legacyName) ?? '';
}
const ANON_KEY = pickKey('SUPABASE_PUBLISHABLE_KEYS', 'SUPABASE_ANON_KEY');
const SERVICE_KEY = pickKey('SUPABASE_SECRET_KEYS', 'SUPABASE_SERVICE_ROLE_KEY');
export const MP_ACCESS_TOKEN = Deno.env.get('MP_ACCESS_TOKEN') ?? '';
export const MP_WEBHOOK_SECRET = Deno.env.get('MP_WEBHOOK_SECRET') ?? '';
export const SITE_URL = Deno.env.get('SITE_URL') ?? 'https://monecont.vercel.app';

/** Sites extras liberados pelo painel (Secrets → ALLOWED_ORIGINS, separados por vírgula). */
const EXTRA_ORIGINS = (Deno.env.get('ALLOWED_ORIGINS') ?? '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

/**
 * CORS só para o site do Monecont: outro site aberto no navegador da pessoa não consegue ler a
 * resposta. O app no celular não manda Origin e não passa por CORS.
 */
export function corsFor(req: Request): Record<string, string> {
  const origin = allowedOrigin(req.headers.get('Origin'), EXTRA_ORIGINS);
  return {
    ...(origin ? { 'Access-Control-Allow-Origin': origin } : {}),
    Vary: 'Origin',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Max-Age': '600',
  };
}

const SAFE_HEADERS = { 'Content-Type': 'application/json', 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-store' };

export function json(req: Request, body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...corsFor(req), ...SAFE_HEADERS } });
}

/** Resposta ao "preflight" do navegador. */
export function preflight(req: Request) {
  return new Response(null, { status: 204, headers: corsFor(req) });
}

/** Log sem dados pessoais: nunca o corpo inteiro das respostas do Mercado Pago (trazem e-mail e nome). */
export function logError(where: string, status: number | string, body?: unknown) {
  const b = body as { message?: unknown; error?: unknown } | undefined;
  const code = typeof b?.error === 'string' ? b.error.slice(0, 60) : typeof b?.message === 'string' ? b.message.slice(0, 80) : '';
  console.error(where, status, code);
}

/** Cliente com poder de servidor: ignora as regras de linha. Só dentro das funções. */
export const admin = createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false } });

/** Quem está chamando, pelo login enviado pelo app. */
export async function callerFrom(req: Request) {
  const auth = req.headers.get('Authorization') ?? '';
  if (!/^Bearer [A-Za-z0-9._-]{20,4096}$/.test(auth)) return null;
  const client = createClient(SUPABASE_URL, ANON_KEY, { global: { headers: { Authorization: auth } }, auth: { persistSession: false } });
  const { data } = await client.auth.getUser();
  return data.user ?? null;
}

export async function mp(path: string, init: RequestInit = {}) {
  const res = await fetch(`https://api.mercadopago.com${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${MP_ACCESS_TOKEN}`, 'Content-Type': 'application/json', ...(init.headers ?? {}) },
    signal: AbortSignal.timeout(15_000),
  });
  const body = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, body };
}
