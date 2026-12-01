import { describe, expect, it } from 'vitest';

import { isTrustedCheckoutUrl, passwordProblem } from '../security';

describe('senha', () => {
  it('aceita senha com letras e números', () => {
    expect(passwordProblem('cafe2026azul', 'jean@exemplo.com')).toBeNull();
    expect(passwordProblem('Ação7riacho')).toBeNull();
  });

  it('recusa curta, só letras, só números, comum e repetida', () => {
    expect(passwordProblem('abc123')).toMatch(/8 caracteres/);
    expect(passwordProblem('somenteletras')).toMatch(/letras e números/);
    expect(passwordProblem('1234567890')).toMatch(/letras e números/);
    expect(passwordProblem('Senha123')).toMatch(/fácil/);
    expect(passwordProblem('a'.repeat(73))).toMatch(/72/);
  });

  it('recusa senha com o e-mail dentro', () => {
    expect(passwordProblem('fulano2026', 'fulano@exemplo.com')).toMatch(/e-mail/);
  });
});

describe('link de pagamento', () => {
  it('só https do Mercado Pago', () => {
    expect(isTrustedCheckoutUrl('https://www.mercadopago.com.br/subscriptions/checkout?preapproval_id=abc')).toBe(true);
    expect(isTrustedCheckoutUrl('https://mercadopago.com/x')).toBe(true);
    expect(isTrustedCheckoutUrl('http://www.mercadopago.com.br/x')).toBe(false);
    expect(isTrustedCheckoutUrl('https://mercadopago.com.br.golpe.com/x')).toBe(false);
    expect(isTrustedCheckoutUrl('https://golpe-mercadopago.com.br/x')).toBe(false);
    expect(isTrustedCheckoutUrl('javascript:alert(1)')).toBe(false);
    expect(isTrustedCheckoutUrl('não é link')).toBe(false);
  });
});
