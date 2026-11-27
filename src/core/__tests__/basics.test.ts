import { describe, expect, it } from 'vitest';
import { categorize, learnRule } from '../categories';
import { addMonths, parseDateFlexible, weekKey } from '../dates';
import { formatBRL, parseMoney, splitInstallments } from '../money';
import { detectInstallment, merchantKey } from '../text';

describe('dinheiro', () => {
  it('lê valores em formatos brasileiros e internacionais', () => {
    expect(parseMoney('R$ 1.234,56')).toBe(123456);
    expect(parseMoney('-1.234,56')).toBe(-123456);
    expect(parseMoney('1234.56')).toBe(123456);
    expect(parseMoney('-55.90')).toBe(-5590);
    expect(parseMoney('1.234')).toBe(123400);
    expect(parseMoney('(12,30)')).toBe(-1230);
    expect(parseMoney('12,30 D')).toBe(-1230);
    expect(parseMoney('12,30 C')).toBe(1230);
    expect(parseMoney('abc')).toBeNull();
    expect(parseMoney('1.500', '.')).toBe(150);
  });

  it('formata em reais', () => {
    expect(formatBRL(123456)).toBe('R$ 1.234,56');
    expect(formatBRL(-5590)).toBe('-R$ 55,90');
    expect(formatBRL(100, { sign: true })).toBe('+R$ 1,00');
  });

  it('divide parcelas sem perder centavos', () => {
    const parts = splitInstallments(100000, 3);
    expect(parts.reduce((a, b) => a + b)).toBe(100000);
    expect(parts).toEqual([33334, 33333, 33333]);
  });
});

describe('datas', () => {
  it('lê formatos de extrato', () => {
    expect(parseDateFlexible('05/11/2026')).toBe('2026-11-05');
    expect(parseDateFlexible('5/1/26')).toBe('2026-01-05');
    expect(parseDateFlexible('2026-11-05')).toBe('2026-11-05');
    expect(parseDateFlexible('20261105120000[-3:BRT]')).toBe('2026-11-05');
    expect(parseDateFlexible('31/02/2026')).toBeNull();
  });

  it('soma meses atravessando o ano', () => {
    expect(addMonths('2026-11', 3)).toBe('2027-02');
    expect(addMonths('2026-01', -1)).toBe('2025-12');
  });

  it('calcula semana ISO', () => {
    expect(weekKey('2026-11-27')).toBe('2026-W48');
    expect(weekKey('2027-01-01')).toBe('2026-W53');
  });
});

describe('texto', () => {
  it('extrai a chave do estabelecimento', () => {
    expect(merchantKey('COMPRA CARTAO DEB IFOOD *RESTAURANTE 12/11')).toBe('IFOOD RESTAURANTE');
    expect(merchantKey('PIX ENVIADO João da Silva')).toBe('JOAO DA SILVA');
    expect(merchantKey('Netflix.com')).toBe('NETFLIX COM');
    expect(merchantKey('GELADEIRA BRASTEMP 07/10')).toBe('GELADEIRA BRASTEMP');
  });

  it('detecta parcelas', () => {
    expect(detectInstallment('GELADEIRA 07/10')).toEqual({ number: 7, total: 10 });
    expect(detectInstallment('LOJA X PARC 3/12')).toEqual({ number: 3, total: 12 });
    expect(detectInstallment('Parcela 2 de 6 Curso')).toEqual({ number: 2, total: 6 });
    expect(detectInstallment('IFOOD 15/11')).toBeNull(); // 15 > 11: é data
    expect(detectInstallment('MERCADO')).toBeNull();
  });
});

describe('categorização', () => {
  it('usa o dicionário', () => {
    expect(categorize('IFOOD *PIZZARIA', -5000, []).categoryId).toBe('delivery');
    expect(categorize('UBER *TRIP', -2000, []).categoryId).toBe('transporte');
    expect(categorize('PAGAMENTO FATURA NUBANK', -200000, []).categoryId).toBe('fatura');
    expect(categorize('PAGTO SALARIO ACME', 540000, []).categoryId).toBe('salario');
    expect(categorize('LOJA DESCONHECIDA', -1000, []).confidence).toBeLessThan(0.5);
  });

  it('aprende com a correção da pessoa', () => {
    const rules = learnRule([], 'PADARIA DO ZE 123', 'restaurantes');
    expect(categorize('PADARIA DO ZE 456', -1500, rules)).toEqual({ categoryId: 'restaurantes', confidence: 1 });
  });
});
