import { describe, expect, it } from 'vitest';

import { FEATURES, founderSpotsLeft, hasFeature, proPricing } from '../plans';

describe('planos', () => {
  it('mensal: R$ 19,90 por mês, sem economia', () => {
    expect(proPricing('mensal')).toMatchObject({ charged: 1990, perMonth: 1990, yearlySavings: 0 });
  });

  it('anual: R$ 179 por ano sai R$ 14,92 por mês e economiza R$ 59,80 (25%)', () => {
    const p = proPricing('anual');
    expect(p.charged).toBe(17900);
    expect(p.perMonth).toBe(1492);
    expect(p.yearlySavings).toBe(5980);
    expect(Math.round(p.savingsPct * 100)).toBe(25);
  });

  it('fundador: R$ 14,90 por mês ou R$ 119 por ano, para os 100 primeiros', () => {
    expect(proPricing('mensal', true).charged).toBe(1490);
    expect(proPricing('anual', true)).toMatchObject({ charged: 11900, perMonth: 992 });
    expect(founderSpotsLeft(0)).toBe(100);
    expect(founderSpotsLeft(97)).toBe(3);
    expect(founderSpotsLeft(130)).toBe(0);
  });

  it('o grátis tem o essencial; o Pro tem tudo', () => {
    expect(hasFeature('gratis', 'linha-do-tempo')).toBe(true);
    expect(hasFeature('gratis', 'cartao-ideal')).toBe(false);
    expect(FEATURES.every((f) => hasFeature('pro', f.id))).toBe(true);
    expect(hasFeature('pro', 'nao-existe')).toBe(false);
  });

  it('conta e sincronização ficam no grátis (a conta é obrigatória)', () => {
    expect(hasFeature('gratis', 'conta')).toBe(true);
  });
});
