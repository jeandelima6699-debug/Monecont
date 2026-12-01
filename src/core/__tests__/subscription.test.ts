import { describe, expect, it } from 'vitest';

import {
  _hmacHex,
  chargeFor,
  FOUNDER_PRICE as SERVER_FOUNDER,
  FOUNDER_SPOTS as SERVER_SPOTS,
  isFounder,
  parseSignature,
  preapprovalBody,
  PRICE as SERVER_PRICE,
  signatureManifest,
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
