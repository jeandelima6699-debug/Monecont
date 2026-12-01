import { describe, expect, it } from 'vitest';

import {
  _hmacHex,
  allowedOrigin,
  chargeFor,
  FOUNDER_PRICE as SERVER_FOUNDER,
  FOUNDER_SPOTS as SERVER_SPOTS,
  isFounder,
  isSafeMpId,
  parseSignature,
  preapprovalBody,
  PRICE as SERVER_PRICE,
  signatureManifest,
  tooSoon,
  verifySignature,
} from '../../../supabase/functions/_shared/billing';
import { FOUNDER_PRICE, FOUNDER_SPOTS, PRO_PRICE } from '../plans';
import { isProActive, subscriptionSummary, type Subscription } from '../subscription';

const sub = (over: Partial<Subscription>): Subscription => ({
  plan: 'mensal',
  founder: false,
  status: 'authorized',
  currentPeriodEnd: '2026-12-31T12:00:00Z',
  amount: 1990,
  ...over,
});

describe('Pro liberado', () => {
  it('ativa: vale até a próxima cobrança mais 3 dias de tolerância', () => {
    expect(isProActive(sub({}), new Date('2026-12-20T00:00:00Z'))).toBe(true);
    expect(isProActive(sub({}), new Date('2027-01-02T00:00:00Z'))).toBe(true);
    expect(isProActive(sub({}), new Date('2027-01-04T00:00:00Z'))).toBe(false);
  });

  it('cancelada: continua até o fim do que já foi pago, sem tolerância', () => {
    const c = sub({ status: 'cancelled' });
    expect(isProActive(c, new Date('2026-12-30T00:00:00Z'))).toBe(true);
    expect(isProActive(c, new Date('2027-01-01T00:00:00Z'))).toBe(false);
    expect(subscriptionSummary(c, new Date('2026-12-30T00:00:00Z'))).toContain('continua até');
  });

  it('esperando pagamento ou sem assinatura: não libera', () => {
    expect(isProActive(sub({ status: 'pending', currentPeriodEnd: null }), new Date())).toBe(false);
    expect(isProActive(null, new Date())).toBe(false);
  });
});

describe('cobrança no servidor', () => {
  it('preços do servidor são os mesmos do app', () => {
    expect(SERVER_PRICE).toEqual(PRO_PRICE);
    expect(SERVER_FOUNDER).toEqual(FOUNDER_PRICE);
    expect(SERVER_SPOTS).toBe(FOUNDER_SPOTS);
  });

  it('fundador: vaga até 100, e quem já é fundador continua', () => {
    expect(isFounder(false, 99)).toBe(true);
    expect(isFounder(false, 100)).toBe(false);
    expect(isFounder(true, 500)).toBe(true);
    expect(chargeFor('anual', true)).toBe(11900);
  });

  it('pedido ao Mercado Pago: anual cobra a cada 12 meses, em reais', () => {
    const b = preapprovalBody({ billing: 'anual', founder: false, userId: 'u1', email: 'a@b.c', siteUrl: 'https://monecont.vercel.app/' });
    expect(b.auto_recurring).toEqual({ frequency: 12, frequency_type: 'months', transaction_amount: 179, currency_id: 'BRL' });
    expect(b.external_reference).toBe('u1');
    expect(b.back_url).toBe('https://monecont.vercel.app/planos?retorno=1');
  });

  it('assinatura do aviso: aceita a certa e recusa a errada', async () => {
    const secret = 'segredo-de-teste';
    expect(signatureManifest('ABC123', 'req-1', '1700')).toBe('id:abc123;request-id:req-1;ts:1700;');
    expect(parseSignature('ts=1700,v1=ff')).toEqual({ ts: '1700', v1: 'ff' });
    const v1 = await _hmacHex(secret, signatureManifest('123', 'req-1', '1700'));
    expect(await verifySignature(secret, `ts=1700,v1=${v1}`, 'req-1', '123')).toBe(true);
    expect(await verifySignature(secret, `ts=1700,v1=${v1}`, 'req-1', '124')).toBe(false);
    expect(await verifySignature(secret, null, 'req-1', '123')).toBe(false);
  });
});

describe('segurança das funções do servidor', () => {
  it('CORS só libera o site do Monecont', () => {
    expect(allowedOrigin('https://monecont.vercel.app')).toBe('https://monecont.vercel.app');
    expect(allowedOrigin('https://monecont.vercel.app.golpe.com')).toBeNull();
    expect(allowedOrigin('https://golpe.com')).toBeNull();
    expect(allowedOrigin(null)).toBeNull();
    expect(allowedOrigin('https://preview.monecont.app', ['https://preview.monecont.app'])).toBe('https://preview.monecont.app');
  });

  it('id do Mercado Pago não deixa passar caminho nem consulta', () => {
    expect(isSafeMpId('2c938084726fca480172750000000000')).toBe(true);
    expect(isSafeMpId('123456789')).toBe(true);
    expect(isSafeMpId('../users/me')).toBe(false);
    expect(isSafeMpId('123?x=1')).toBe(false);
    expect(isSafeMpId('')).toBe(false);
    expect(isSafeMpId(42)).toBe(false);
    expect(isSafeMpId('a'.repeat(65))).toBe(false);
  });

  it('um link de pagamento por minuto', () => {
    const now = Date.parse('2026-12-01T12:00:00Z');
    expect(tooSoon('pending', '2026-12-01T11:59:30Z', now)).toBe(true);
    expect(tooSoon('pending', '2026-12-01T11:58:00Z', now)).toBe(false);
    expect(tooSoon('cancelled', '2026-12-01T11:59:30Z', now)).toBe(false);
    expect(tooSoon(undefined, undefined, now)).toBe(false);
  });
});
