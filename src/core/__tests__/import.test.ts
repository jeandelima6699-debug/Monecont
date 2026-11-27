import { describe, expect, it } from 'vitest';
import { applyImport, prepareImport } from '../import/pipeline';
import { parseStatement } from '../import/parsers';
import { emptyState } from '../state';
import type { FinanceState } from '../types';

let n = 0;
const newId = () => `id${++n}`;

const OFX = `OFXHEADER:100
DATA:OFXSGML
<OFX>
<SIGNONMSGSRSV1><SONRS><FI><ORG>Banco Teste</FI></SONRS></SIGNONMSGSRSV1>
<BANKMSGSRSV1><STMTTRNRS><STMTRS>
<BANKTRANLIST>
<STMTTRN>
<TRNTYPE>CREDIT
<DTPOSTED>20260905100000[-3:BRT]
<TRNAMT>5400.00
<FITID>A1
<MEMO>PAGTO SALARIO ACME
</STMTTRN>
<STMTTRN>
<TRNTYPE>DEBIT
<DTPOSTED>20260910
<TRNAMT>-1650.00
<FITID>A2
<MEMO>ALUGUEL
</STMTTRN>
<STMTTRN>
<TRNTYPE>CREDIT
<DTPOSTED>20261005
<TRNAMT>5400.00
<FITID>A3
<MEMO>PAGTO SALARIO ACME
</STMTTRN>
<STMTTRN>
<TRNTYPE>DEBIT
<DTPOSTED>20261010
<TRNAMT>-1650.00
<FITID>A4
<MEMO>ALUGUEL
</STMTTRN>
<STMTTRN>
<TRNTYPE>DEBIT
<DTPOSTED>20261012
<TRNAMT>-42.50
<FITID>A5
<MEMO>IFOOD *PIZZARIA
</STMTTRN>
</BANKTRANLIST>
</STMTRS></STMTTRNRS></BANKMSGSRSV1>
</OFX>`;

function stateWithAccount(): FinanceState {
  const s = emptyState('2026-11-27');
  s.accounts = [{ id: 'acc', name: 'Conta', kind: 'corrente', initialBalance: 0 }];
  s.cards = [{ id: 'card', name: 'Nubank', limit: 800000, closingDay: 28, dueDay: 5, color: '#000', paidInvoices: [] }];
  return s;
}

describe('leitura de arquivos', () => {
  it('lê OFX', () => {
    const p = parseStatement(OFX, 'extrato.ofx');
    expect(p.format).toBe('ofx');
    expect(p.kind).toBe('conta');
    expect(p.bankName).toBe('Banco Teste');
    expect(p.transactions).toHaveLength(5);
    expect(p.transactions[0]).toMatchObject({ date: '2026-09-05', amount: 540000, externalId: 'A1' });
    expect(p.periodStart).toBe('2026-09-05');
    expect(p.periodEnd).toBe('2026-10-12');
  });

  it('lê CSV com ponto e vírgula e valor brasileiro', () => {
    const csv = `Data;Histórico;Valor
01/11/2026;SALDO ANTERIOR;1.000,00
03/11/2026;COMPRA CARTAO DEB MERCADO BOM;-245,30
05/11/2026;PAGTO SALARIO;5.400,00`;
    const p = parseStatement(csv, 'extrato.csv');
    expect(p.transactions.map((t) => t.amount)).toEqual([-24530, 540000]);
    expect(p.kind).toBe('conta');
  });

  it('lê CSV com colunas de débito e crédito', () => {
    const csv = `"Data","Descrição","Débito","Crédito"
"03/11/2026","UBER *TRIP","25,90",""
"05/11/2026","PIX RECEBIDO MARIA","","150,00"`;
    const p = parseStatement(csv, 'x.csv');
    expect(p.transactions.map((t) => t.amount)).toEqual([-2590, 15000]);
  });

  it('lê fatura de cartão em CSV (compras positivas) e inverte o sinal', () => {
    const csv = `date,title,amount
2026-11-02,Ifood,42.90
2026-11-03,Geladeira 07/10,289.00
2026-11-04,Netflix.com,55.90
2026-11-05,Pagamento recebido,-1932.10`;
    const p = parseStatement(csv, 'fatura.csv');
    expect(p.kind).toBe('cartao');
    expect(p.transactions.map((t) => t.amount)).toEqual([-4290, -28900, -5590, 193210]);
  });

  it('lê CSV sem cabeçalho', () => {
    const csv = `03/11/2026,MERCADO BOM,-245.30
04/11/2026,UBER TRIP,-25.90
05/11/2026,SALARIO,5400.00`;
    const p = parseStatement(csv, 'x.csv');
    expect(p.transactions).toHaveLength(3);
    expect(p.transactions[0].description).toBe('MERCADO BOM');
  });

  it('recusa PDF com mensagem clara', () => {
    expect(() => parseStatement('%PDF-1.7 ...', 'extrato.pdf')).toThrow(/OFX ou CSV/);
  });
});

describe('importação', () => {
  it('importa, sugere fixas e não duplica ao reimportar', () => {
    let s = stateWithAccount();
    const parsed = parseStatement(OFX, 'extrato.ofx');
    const prev = prepareImport(s, parsed, { accountId: 'acc' }, 'extrato.ofx', newId);
    expect(prev.newTransactions).toHaveLength(5);
    const keys = prev.suggestions.map((x) => x.matchKey).sort();
    expect(keys).toEqual(['ALUGUEL', 'SALARIO ACME']);
    s = applyImport(s, prev, prev.suggestions, newId);
    expect(s.recurrences).toHaveLength(2);
    expect(s.transactions.filter((t) => t.recurrenceId)).toHaveLength(4);

    const again = prepareImport(s, parsed, { accountId: 'acc' }, 'extrato.ofx', newId);
    expect(again.newTransactions).toHaveLength(0);
    expect(again.duplicates).toBe(5);
  });

  it('reconhece lançamento manual que depois aparece no extrato', () => {
    const s = stateWithAccount();
    s.transactions = [
      { id: 'm1', date: '2026-10-11', description: 'pizza', amount: -4250, categoryId: 'delivery', accountId: 'acc', source: 'manual', fingerprint: 'acc|manual:m1' },
    ];
    const prev = prepareImport(s, parseStatement(OFX, 'e.ofx'), { accountId: 'acc' }, 'e.ofx', newId);
    expect(prev.matchedManual).toBe(1);
    expect(prev.newTransactions.find((t) => t.description.includes('IFOOD'))).toBeUndefined();
  });

  it('linhas idênticas no mesmo arquivo não viram duplicata', () => {
    const csv = `Data;Descrição;Valor
03/11/2026;CAFE;-8,00
03/11/2026;CAFE;-8,00`;
    const prev = prepareImport(stateWithAccount(), parseStatement(csv, 'c.csv'), { accountId: 'acc' }, 'c.csv', newId);
    expect(prev.newTransactions).toHaveLength(2);
  });

  it('cria plano de parcelamento a partir da fatura', () => {
    let s = stateWithAccount();
    const csv = `date,title,amount
2026-10-30,Ifood,42.90
2026-11-10,Ifood,30.00
2026-11-03,Geladeira 07/10,289.00`;
    const prev = prepareImport(s, parseStatement(csv, 'f.csv'), { cardId: 'card' }, 'f.csv', newId);
    // Compras de 30/10 a 28/11 caem na fatura que vence em 05/12.
    expect(prev.statementDueMonth).toBe('2026-12');
    expect(prev.newPlans).toHaveLength(1);
    expect(prev.newPlans[0]).toMatchObject({ total: 10, installmentAmount: -28900, firstDueMonth: '2026-06' });
    s = applyImport(s, prev, [], newId);

    // Na fatura seguinte, a parcela 8/10 se liga ao mesmo plano.
    const next = `date,title,amount
2026-12-03,Geladeira 08/10,289.00
2026-12-04,Uber,20.00`;
    const prev2 = prepareImport(s, parseStatement(next, 'f2.csv'), { cardId: 'card' }, 'f2.csv', newId);
    expect(prev2.newPlans).toHaveLength(0);
    expect(prev2.newTransactions[0].installment?.planId).toBe(prev.newPlans[0].id);
  });
});

describe('sugestões de fixas', () => {
  it('consumo do dia a dia vem com confiança baixa (desmarcado)', () => {
    const lines = ['Data;Descrição;Valor'];
    for (const m of ['09', '10', '11']) {
      lines.push(`08/${m}/2026;IFOOD *RESTAURANTE;-48,90`);
      lines.push(`10/${m}/2026;ALUGUEL APTO;-1.400,00`);
    }
    const s = stateWithAccount();
    const prev = prepareImport(s, parseStatement(lines.join('\n'), 'x.csv'), { accountId: 'acc' }, 'x.csv', newId);
    const ifood = prev.suggestions.find((x) => x.matchKey === 'IFOOD RESTAURANTE')!;
    const rent = prev.suggestions.find((x) => x.matchKey === 'ALUGUEL APTO')!;
    expect(ifood.confidence).toBeLessThan(0.6);
    expect(rent.confidence).toBeGreaterThanOrEqual(0.6);
    expect(rent.name).toBe('Aluguel Apto');
  });
});

describe('lançamento manual x extrato', () => {
  it('não confunde contas fixas diferentes com o mesmo valor', () => {
    const s = stateWithAccount();
    s.recurrences = [
      { id: 'r1', name: 'Internet', kind: 'despesa', amount: -9990, dayOfMonth: 15, categoryId: 'telefone', matchKey: 'VIVO FIBRA', variable: false, active: true, reminderDaysBefore: 2, paidMonths: [], accountId: 'acc' },
    ];
    s.transactions = [
      { id: 'm1', date: '2026-11-15', description: 'VIVO FIBRA', amount: -9990, categoryId: 'telefone', accountId: 'acc', source: 'manual', fingerprint: 'x', recurrenceId: 'r1' },
      { id: 'm2', date: '2026-11-02', description: 'cinema', amount: -4000, categoryId: 'lazer', accountId: 'acc', source: 'manual', fingerprint: 'y' },
    ];
    const csv = `Data;Descrição;Valor
15/11/2026;CLARO INTERNET;-99,90
04/11/2026;POSTO SHELL;-40,00`;
    const prev = prepareImport(s, parseStatement(csv, 'c.csv'), { accountId: 'acc' }, 'c.csv', newId);
    expect(prev.matchedManual).toBe(0);
    expect(prev.newTransactions).toHaveLength(2);
  });
});

describe('conta fixa paga no app e depois vista no extrato', () => {
  it('reconhece o "Paguei" mesmo com nome diferente do banco', () => {
    const s = stateWithAccount();
    s.recurrences = [
      { id: 'r1', name: 'Aluguel', kind: 'despesa', amount: -140000, dayOfMonth: 10, categoryId: 'moradia', matchKey: 'ALUGUEL', variable: false, active: true, reminderDaysBefore: 2, paidMonths: ['2026-11'], accountId: 'acc' },
    ];
    s.transactions = [
      { id: 'm1', date: '2026-11-09', description: 'Aluguel', amount: -140000, categoryId: 'moradia', accountId: 'acc', source: 'manual', fingerprint: 'x', recurrenceId: 'r1' },
    ];
    const csv = `Data;Descrição;Valor
10/11/2026;PIX ENVIADO ALUGUEL APTO;-1.400,00
11/11/2026;MERCADO;-10,00`;
    const prev = prepareImport(s, parseStatement(csv, 'c.csv'), { accountId: 'acc' }, 'c.csv', newId);
    expect(prev.matchedManual).toBe(1);
  });
});
