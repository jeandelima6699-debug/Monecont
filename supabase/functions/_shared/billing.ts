/**
 * Regras da cobrança usadas pelas funções do servidor (Supabase Edge Functions).
 * TypeScript puro, sem Deno: o mesmo arquivo é testado pelo Vitest do app
 * (src/core/__tests__/billingServer.test.ts), que também confere se os preços batem com
 * `src/core/plans.ts`.
 */

export type Billing = 'mensal' | 'anual';
export type Status = 'pending' | 'authorized' | 'paused' | 'cancelled';

/** Centavos. Iguais a PRO_PRICE e FOUNDER_PRICE de src/core/plans.ts. */
export const PRICE: Record<Billing, number> = { mensal: 1990, anual: 17900 };
export const FOUNDER_PRICE: Record<Billing, number> = { mensal: 1490, anual: 11900 };
export const FOUNDER_SPOTS = 100;

export function isBilling(v: unknown): v is Billing {
  return v === 'mensal' || v === 'anual';
}

export function chargeFor(billing: Billing, founder: boolean): number {
  return (founder ? FOUNDER_PRICE : PRICE)[billing];
}

/** Fundador: quem já foi fundador continua; os outros só enquanto houver vaga. */
export function isFounder(alreadyFounder: boolean, spotsTaken: number): boolean {
  return alreadyFounder || spotsTaken < FOUNDER_SPOTS;
}

/** Corpo do pedido de assinatura (preapproval) no Mercado Pago. */
export function preapprovalBody(input: { billing: Billing; founder: boolean; userId: string; email: string; siteUrl: string }) {
  const { billing, founder, userId, email, siteUrl } = input;
  return {
    reason: `Monecont Pro ${billing === 'anual' ? 'anual' : 'mensal'}${founder ? ' · fundador' : ''}`,
    external_reference: userId,
    payer_email: email,
    back_url: `${siteUrl.replace(/\/$/, '')}/planos?retorno=1`,
    status: 'pending',
    auto_recurring: {
      frequency: billing === 'anual' ? 12 : 1,
      frequency_type: 'months',
      transaction_amount: chargeFor(billing, founder) / 100,
      currency_id: 'BRL',
    },
  };
}

export function toStatus(mpStatus: unknown): Status | null {
  return mpStatus === 'pending' || mpStatus === 'authorized' || mpStatus === 'paused' || mpStatus === 'cancelled' ? mpStatus : null;
}

/** Lê o cabeçalho x-signature do Mercado Pago: "ts=...,v1=...". */
export function parseSignature(header: string | null): { ts: string; v1: string } | null {
  if (!header) return null;
  const parts = Object.fromEntries(
    header.split(',').map((p) => {
      const [k, ...v] = p.split('=');
      return [k.trim(), v.join('=').trim()];
    }),
  );
  return parts.ts && parts.v1 ? { ts: parts.ts, v1: parts.v1 } : null;
}

/** Texto que o Mercado Pago assina: "id:<data.id>;request-id:<x-request-id>;ts:<ts>;" (partes ausentes saem). */
export function signatureManifest(dataId: string | null, requestId: string | null, ts: string): string {
  let m = '';
  if (dataId) m += `id:${/^[a-z0-9]+$/i.test(dataId) ? dataId.toLowerCase() : dataId};`;
  if (requestId) m += `request-id:${requestId};`;
  m += `ts:${ts};`;
  return m;
}

async function hmacHex(secret: string, message: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(message));
  return Array.from(new Uint8Array(sig), (b) => b.toString(16).padStart(2, '0')).join('');
}

/** Confere se o aviso veio mesmo do Mercado Pago. */
export async function verifySignature(secret: string, header: string | null, requestId: string | null, dataId: string | null): Promise<boolean> {
  const sig = parseSignature(header);
  if (!sig || !secret) return false;
  const expected = await hmacHex(secret, signatureManifest(dataId, requestId, sig.ts));
  if (expected.length !== sig.v1.length) return false;
  let diff = 0;
  for (let i = 0; i < expected.length; i++) diff |= expected.charCodeAt(i) ^ sig.v1.charCodeAt(i);
  return diff === 0;
}

/** Exposto só para o teste montar um aviso válido. */
export const _hmacHex = hmacHex;

// ---------------------------------------------------------------- Segurança

/** Sites que podem chamar as funções pelo navegador. O app no celular não manda Origin. */
export const ALLOWED_ORIGINS = ['https://monecont.vercel.app', 'http://localhost:8081', 'http://localhost:19006'];

/** Devolve a origem para o cabeçalho CORS, ou null quando o site não é do Monecont. */
export function allowedOrigin(origin: string | null, extra: string[] = []): string | null {
  if (!origin) return null;
  return [...ALLOWED_ORIGINS, ...extra].includes(origin) ? origin : null;
}

/** Ids do Mercado Pago: letras, números e hífen. Qualquer outra coisa é recusada antes de ir à API. */
export function isSafeMpId(id: unknown): id is string {
  return typeof id === 'string' && /^[A-Za-z0-9-]{1,64}$/.test(id);
}

/** Intervalo mínimo entre dois pedidos de assinatura da mesma pessoa. */
export const CHECKOUT_COOLDOWN_MS = 60_000;

/** true quando a pessoa pediu um link de pagamento há menos de 1 minuto (evita abuso da API). */
export function tooSoon(lastStatus: string | null | undefined, lastUpdate: string | null | undefined, now: number): boolean {
  if (lastStatus !== 'pending' || !lastUpdate) return false;
  const t = Date.parse(lastUpdate);
  return Number.isFinite(t) && now - t < CHECKOUT_COOLDOWN_MS;
}

