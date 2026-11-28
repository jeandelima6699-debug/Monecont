import { describe, expect, it } from 'vitest';

import { ImportError } from '../import/parsers';
import { parsePdfText } from '../import/pdfText';
import { categorize } from '../categories';
import { merchantKey, stripInstallment } from '../text';

const TODAY = '2026-11-27';

describe('PDF de fatura de cartão', () => {
  const fatura = [
    'Olá, Jean. Esta é a sua fatura de novembro',
    'Vencimento da fatura 05 DEZ 2026   Total a pagar R$ 1.230,20',
    'Limite total R$ 6.000,00',
    'TRANSAÇÕES DE 29 OUT A 28 NOV',
    '29 OUT   Ifood *Restaurante Bom   45,90',
    '02 NOV   Uber *Trip   18,40',
    '05 NOV   Amazon - Parcela 2/10   120,00',
    '10 NOV   Pagamento recebido   −R$ 1.500,00',
    '15 NOV   Estorno Netflix   55,90',
    'Total de compras   184,30',
  ].join('\n');

  it('lê compras como gasto e pagamento/estorno como crédito', () => {
    const p = parsePdfText(fatura, TODAY);
    expect(p.format).toBe('pdf');
    expect(p.kind).toBe('cartao');
    expect(p.transactions.map((t) => [t.date, t.description, t.amount])).toEqual([
      ['2026-10-29', 'Ifood *Restaurante Bom', -4590],
      ['2026-11-02', 'Uber *Trip', -1840],
      ['2026-11-05', 'Amazon - Parcela 2/10', -12000],
      ['2026-11-10', 'Pagamento recebido', 150000],
      ['2026-11-15', 'Estorno Netflix', 5590],
    ]);
  });

  it('fatura de janeiro com compras de dezembro fica no ano certo', () => {
    const p = parsePdfText(['Fatura do cartão', 'Vencimento 10/01/2027', '20/12 Mercado Livre 99,90', '03/01 Padaria 12,00'].join('\n'), '2027-01-05');
    expect(p.transactions.map((t) => t.date)).toEqual(['2026-12-20', '2027-01-03']);
  });
});

describe('PDF de extrato de conta', () => {
  it('data em cada linha: usa o valor e ignora a coluna de saldo', () => {
    const extrato = [
      'Extrato de conta corrente   período 01/11/2026 a 27/11/2026',
      'data   lançamento   valor (R$)   saldo (R$)',
      '01/11/2026   SALDO ANTERIOR   2.000,00',
      '05/11/2026   PIX RECEBIDO JOAO   450,00   2.450,00',
      '05/11/2026   PAGTO SALARIO ACME   4.500,00   6.950,00',
      '06/11/2026   PIX ENVIADO MARIA   -120,00   6.830,00',
      '07/11/2026   BOLETO ENEL   189,50 D',
      '08/11/2026   COMPRA CARTAO DEBITO PADARIA   -23,00',
    ].join('\n');
    const p = parsePdfText(extrato, TODAY);
    expect(p.kind).toBe('conta');
    expect(p.transactions.map((t) => [t.description, t.amount])).toEqual([
      ['PIX RECEBIDO JOAO', 45000],
      ['PAGTO SALARIO ACME', 450000],
      ['PIX ENVIADO MARIA', -12000],
      ['BOLETO ENEL', -18950],
      ['COMPRA CARTAO DEBITO PADARIA', -2300],
    ]);
  });

  it('agrupado por dia com seções de entradas e saídas', () => {
    const extrato = [
      'Extrato de conta',
      '05 NOV 2026   Total de entradas   + 4.500,00',
      'Transferência recebida pelo Pix ACME LTDA   4.500,00',
      'Total de saídas   - 143,00',
      'Compra no débito PADARIA DO ZE   23,00',
      'Transferência enviada pelo Pix MARIA   120,00',
      '06 NOV 2026   Total de saídas   - 59,90',
      'Compra no débito NETFLIX   59,90',
    ].join('\n');
    const p = parsePdfText(extrato, TODAY);
    expect(p.transactions.map((t) => [t.date, t.description, t.amount])).toEqual([
      ['2026-11-05', 'Transferência recebida pelo Pix ACME LTDA', 450000],
      ['2026-11-05', 'Compra no débito PADARIA DO ZE', -2300],
      ['2026-11-05', 'Transferência enviada pelo Pix MARIA', -12000],
      ['2026-11-06', 'Compra no débito NETFLIX', -5990],
    ]);
  });
});

describe('PDF que não dá para ler', () => {
  it('avisa quando não tem texto (foto ou digitalização)', () => {
    expect(() => parsePdfText('   \n  ', TODAY)).toThrow(ImportError);
  });

  it('avisa quando não reconhece nenhuma transação', () => {
    expect(() => parsePdfText('Contrato de prestação de serviços\nCláusula 1', TODAY)).toThrow(/não reconheci/);
  });
});

describe('nome de compra parcelada', () => {
  it('tira a parcela e o separador que sobra', () => {
    expect(stripInstallment('Amazon - Parcela 2/10')).toBe('Amazon');
    expect(stripInstallment('MAGALU 03/12')).toBe('MAGALU');
  });
});

describe('extrato do Itaú (modelo real, dados fictícios)', () => {
  // Mesmo layout do PDF do Itaú: data, tipo, descrição, valor com "-" nas saídas, saldo do dia numa linha à parte,
  // descrição que quebra em várias linhas e "Lançamentos futuros" no topo.
  const itau = [
    'Saldo em conta',
    'R$ 7,45',
    'Extrato conta corrente',
    'Período de visualização: 01/10/2026 até 27/11/2026   Emitido em: 27/11/2026 10:00:00',
    'Lançamentos futuros',
    'Data   Lançamentos   Descrição   Valor (R$)   Saldo (R$)',
    '30/11/2026   SALÁRIO   REMUNERACAO/SALARIO   1.000,00',
    'Lançamentos',
    'Data   Lançamentos   Descrição   Valor (R$)   Saldo (R$)',
    '25/11/2026   7,45',
    '25/11/2026   PAGAMENTO DE PIX QR   LOJA DE CONVENIENCIA X   -12,50',
    'CODE   COMERCIO DE',
    'ALIMENTOS LTDA.',
    '24/11/2026   PIX DEVOLVIDO   UBER DO BRASIL   18,00',
    'TECNOLOGIA LTDA.',
    '24/11/2026   PAGAMENTO DE PIX QR   UBER DO BRASIL   -18,00',
    '23/11/2026   RENDIMENTOS   REND PAGO APLIC AUT   0,01',
    '23/11/2026   SAQUE   SAQUE BANCO24H   -100,00',
    '123456789',
    '19/11/2026   SALÁRIO   EMPRESA EXEMPLO   2.000,00',
    '14/11/2026   PIX RECEBIDO   FULANO DE TAL   150,00',
    '14/11/2026   COMPRA DÉBITO   MERCADO EXEMPLO   -30,00',
    '(=) saldo total disponível   R$ 7,45',
  ].join('\n');

  it('lê valores, entradas sem sinal e ignora saldo do dia e lançamento futuro', () => {
    const p = parsePdfText(itau, TODAY);
    expect(p.kind).toBe('conta');
    expect(p.transactions.map((t) => [t.date, t.amount])).toEqual([
      ['2026-11-14', 15000],
      ['2026-11-14', -3000],
      ['2026-11-19', 200000],
      ['2026-11-23', 1],
      ['2026-11-23', -10000],
      ['2026-11-24', 1800],
      ['2026-11-24', -1800],
      ['2026-11-25', -1250],
    ]);
    expect(p.warnings.join(' ')).toContain('1 lançamento(s) futuro(s)');
  });

  it('cada Pix por QR code vira o estabelecimento certo, não "PAGAMENTO DE PIX"', () => {
    expect(merchantKey('PAGAMENTO DE PIX QR 99 TECNOLOGIA LTDA')).toBe('99 TECNOLOGIA LTDA');
    expect(merchantKey('PAGAMENTO DE PIX QR SUPER GRILL EXPRESS')).toBe('SUPER GRILL EXPRESS');
    expect(merchantKey('SAQUE SAQUE BANCO24H')).toBe('BANCO24H');
  });

  it('categoriza os estabelecimentos comuns desse extrato', () => {
    const cat = (d: string, v = -1000) => categorize(d, v, []).categoryId;
    expect(cat('PAGAMENTO DE PIX QR 99 TECNOLOGIA LTDA')).toBe('transporte');
    expect(cat('COMPRA DÉBITO KFC SHOPPING')).toBe('restaurantes');
    expect(cat('PAGAMENTO DE PIX QR ARCOS DOURADOS')).toBe('restaurantes');
    expect(cat('COMPRA DÉBITO INDITEX BRASIL LTDA')).toBe('compras');
    expect(cat('COMPRA DÉBITO DROGA BOA FARMA')).toBe('saude');
    expect(cat('PAGAMENTO DE PIX QR NU PAGAMENTOS S/A')).toBe('fatura');
    expect(cat('PAGAMENTO DE PIX QR CLARO NXT')).toBe('telefone');
    expect(cat('SALÁRIO EMPRESA EXEMPLO', 200000)).toBe('salario');
  });
});
