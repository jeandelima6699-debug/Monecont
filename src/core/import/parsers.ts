import { parseDateFlexible } from '../dates';
import { parseMoney } from '../money';
import { normalizeText } from '../text';
import type { Cents, ISODate } from '../types';

export interface ParsedTransaction {
  date: ISODate;
  description: string;
  amount: Cents;
  /** Identificador do banco (FITID no OFX), quando existir. */
  externalId?: string;
}

export interface ParsedStatement {
  format: 'ofx' | 'csv' | 'pdf';
  /** 'cartao' quando o arquivo é fatura de cartão. */
  kind: 'conta' | 'cartao';
  transactions: ParsedTransaction[];
  bankName?: string;
  periodStart?: ISODate;
  periodEnd?: ISODate;
  warnings: string[];
}

export class ImportError extends Error {}

/** Linhas de saldo que alguns bancos colocam no meio do extrato. */
const BALANCE_ROW = /^(SALDO|S A L D O|SDO|SALDO ANTERIOR|SALDO DO DIA|SALDO FINAL|TOTAL)\b/;

export function parseStatement(content: string, fileName = ''): ParsedStatement {
  const text = content.replace(/^﻿/, '');
  const lower = fileName.toLowerCase();
  if (lower.endsWith('.ofx') || lower.endsWith('.qfx') || /<OFX>|OFXHEADER|<STMTTRN>/i.test(text)) {
    return parseOFX(text);
  }
  if (lower.endsWith('.pdf') || text.startsWith('%PDF')) {
    throw new ImportError(
      'Leitura de PDF chega na próxima fase. Por enquanto, exporte o extrato em OFX ou CSV no app do seu banco.',
    );
  }
  return parseCSV(text);
}

// ---------------------------------------------------------------- OFX

function ofxTag(block: string, tag: string): string | undefined {
  // Funciona com OFX 1.x (SGML, sem tag de fechamento) e 2.x (XML).
  const re = new RegExp(`<${tag}>([^<\\r\\n]*)`, 'i');
  const m = block.match(re);
  return m ? m[1].trim() : undefined;
}

export function parseOFX(text: string): ParsedStatement {
  const warnings: string[] = [];
  const kind: ParsedStatement['kind'] = /<CCSTMTRS>|<CREDITCARDMSGSRSV1>/i.test(text) ? 'cartao' : 'conta';
  const blocks = text.split(/<STMTTRN>/i).slice(1).map((b) => b.split(/<\/STMTTRN>/i)[0]);
  if (!blocks.length) throw new ImportError('Não encontrei transações neste arquivo OFX.');

  const transactions: ParsedTransaction[] = [];
  for (const b of blocks) {
    const date = parseDateFlexible(ofxTag(b, 'DTPOSTED') ?? ofxTag(b, 'DTUSER') ?? '');
    const amount = parseMoney(ofxTag(b, 'TRNAMT') ?? '', 'auto');
    const memo = ofxTag(b, 'MEMO');
    const name = ofxTag(b, 'NAME');
    const description = decodeEntities([name, memo].filter(Boolean).join(' ').trim() || 'Sem descrição');
    if (!date || amount === null) {
      warnings.push(`Ignorei uma transação com data ou valor inválido (${description}).`);
      continue;
    }
    if (amount === 0) continue;
    transactions.push({ date, description: dedupeWords(description), amount, externalId: ofxTag(b, 'FITID') });
  }
  const bankName = ofxTag(text, 'ORG');
  return finish({ format: 'ofx', kind, transactions, bankName, warnings });
}

function decodeEntities(s: string): string {
  return s.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&apos;/g, "'").replace(/&quot;/g, '"');
}

/** Alguns bancos repetem o mesmo texto em NAME e MEMO. */
function dedupeWords(s: string): string {
  const half = Math.floor(s.length / 2);
  const a = s.slice(0, half).trim();
  const b = s.slice(half).trim();
  return a && a === b ? a : s;
}

// ---------------------------------------------------------------- CSV

function detectDelimiter(lines: string[]): string {
  const candidates = [';', ',', '\t', '|'];
  let best = ',';
  let bestScore = -1;
  for (const d of candidates) {
    const counts = lines.slice(0, 15).map((l) => splitCSVLine(l, d).length);
    const common = mode(counts);
    if (common < 2) continue;
    const score = counts.filter((c) => c === common).length * common;
    if (score > bestScore) {
      bestScore = score;
      best = d;
    }
  }
  return best;
}

function mode(values: number[]): number {
  const freq = new Map<number, number>();
  for (const v of values) freq.set(v, (freq.get(v) ?? 0) + 1);
  let best = 0;
  let bestN = 0;
  for (const [v, n] of freq) if (n > bestN || (n === bestN && v > best)) [best, bestN] = [v, n];
  return best;
}

export function splitCSVLine(line: string, delimiter: string): string[] {
  const out: string[] = [];
  let cur = '';
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (quoted) {
      if (ch === '"' && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else cur += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === delimiter) {
      out.push(cur.trim());
      cur = '';
    } else cur += ch;
  }
  out.push(cur.trim());
  return out;
}

const HEADER = {
  date: /^(DATA|DATE|DT|DATA LANCAMENTO|DATA DA COMPRA|DATA MOVIMENTO)/,
  description: /^(DESCRICAO|HISTORICO|LANCAMENTO|ESTABELECIMENTO|TITLE|DESCRIPTION|MEMO|DETALHES|IDENTIFICACAO)/,
  amount: /^(VALOR|AMOUNT|VALUE|VALOR R|QUANTIA)/,
  debit: /^(DEBITO|SAIDA|SAIDAS|DEBIT)/,
  credit: /^(CREDITO|ENTRADA|ENTRADAS|CREDIT)/,
};

interface Columns {
  date: number;
  description: number;
  amount?: number;
  debit?: number;
  credit?: number;
}

function findHeader(rows: string[][]): { index: number; cols: Columns } | null {
  for (let i = 0; i < Math.min(rows.length, 20); i++) {
    const cells = rows[i].map((c) => normalizeText(c));
    const find = (re: RegExp) => cells.findIndex((c) => re.test(c));
    const date = find(HEADER.date);
    const description = find(HEADER.description);
    const amount = find(HEADER.amount);
    const debit = find(HEADER.debit);
    const credit = find(HEADER.credit);
    if (date >= 0 && description >= 0 && (amount >= 0 || debit >= 0 || credit >= 0)) {
      return {
        index: i,
        cols: {
          date,
          description,
          amount: amount >= 0 ? amount : undefined,
          debit: debit >= 0 ? debit : undefined,
          credit: credit >= 0 ? credit : undefined,
        },
      };
    }
  }
  return null;
}

/** Sem cabeçalho: descobre as colunas olhando o conteúdo. */
function inferColumns(rows: string[][]): Columns | null {
  const width = mode(rows.map((r) => r.length));
  const sample = rows.filter((r) => r.length === width).slice(0, 50);
  if (!sample.length) return null;
  let date = -1;
  let amount = -1;
  let description = -1;
  let bestText = 0;
  for (let c = 0; c < width; c++) {
    const vals = sample.map((r) => r[c] ?? '');
    const dates = vals.filter((v) => parseDateFlexible(v)).length;
    const money = vals.filter((v) => /\d/.test(v) && parseMoney(v) !== null && !parseDateFlexible(v)).length;
    const textLen = vals.reduce((a, v) => a + (/[A-Za-z]/.test(v) ? v.length : 0), 0);
    if (date < 0 && dates >= sample.length * 0.7) date = c;
    else if (amount < 0 && money >= sample.length * 0.7) amount = c;
    if (textLen > bestText && c !== date) {
      bestText = textLen;
      description = c;
    }
  }
  if (date < 0 || amount < 0 || description < 0) return null;
  return { date, description, amount };
}

function detectDecimal(values: string[]): ',' | '.' {
  let comma = 0;
  let dot = 0;
  for (const v of values) {
    if (/,\d{1,2}\s*[DC]?\)?$/.test(v.trim())) comma++;
    else if (/\.\d{1,2}\s*[DC]?\)?$/.test(v.trim())) dot++;
  }
  return dot > comma ? '.' : ',';
}

export function parseCSV(text: string): ParsedStatement {
  const warnings: string[] = [];
  const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) throw new ImportError('O arquivo está vazio ou tem só uma linha.');
  const delimiter = detectDelimiter(lines);
  const rows = lines.map((l) => splitCSVLine(l, delimiter));

  const header = findHeader(rows);
  const cols = header?.cols ?? inferColumns(rows);
  if (!cols) {
    throw new ImportError('Não consegui identificar as colunas de data, descrição e valor neste CSV.');
  }
  const body = header ? rows.slice(header.index + 1) : rows;
  const moneyCells = body.flatMap((r) =>
    [cols.amount, cols.debit, cols.credit].filter((c): c is number => c !== undefined).map((c) => r[c] ?? ''),
  );
  const decimal = detectDecimal(moneyCells);

  const transactions: ParsedTransaction[] = [];
  let skipped = 0;
  for (const r of body) {
    const date = parseDateFlexible(r[cols.date] ?? '');
    const description = (r[cols.description] ?? '').trim();
    if (!date || !description) {
      skipped++;
      continue;
    }
    if (BALANCE_ROW.test(normalizeText(description))) continue;
    let amount: number | null = null;
    if (cols.amount !== undefined) amount = parseMoney(r[cols.amount] ?? '', decimal);
    else {
      const debit = cols.debit !== undefined ? parseMoney(r[cols.debit] ?? '', decimal) : null;
      const credit = cols.credit !== undefined ? parseMoney(r[cols.credit] ?? '', decimal) : null;
      if (debit) amount = -Math.abs(debit);
      else if (credit) amount = Math.abs(credit);
    }
    if (amount === null || amount === 0) {
      skipped++;
      continue;
    }
    transactions.push({ date, description, amount });
  }
  if (skipped > 0) warnings.push(`${skipped} linha(s) sem data ou valor foram ignoradas.`);
  if (!transactions.length) throw new ImportError('Não encontrei transações válidas neste CSV.');

  // Faturas de cartão costumam vir com compras positivas. Se quase tudo é positivo e
  // há palavras de fatura, invertemos o sinal para compras ficarem negativas.
  const positives = transactions.filter((t) => t.amount > 0).length;
  const looksLikeCard =
    positives / transactions.length > 0.6 &&
    transactions.some((t) => /PAGAMENTO RECEBIDO|PAGAMENTO EFETUADO|PAGAMENTO DE FATURA/.test(normalizeText(t.description)));
  const mostlyPositive = positives / transactions.length > 0.9;
  const kind: ParsedStatement['kind'] = looksLikeCard || mostlyPositive ? 'cartao' : 'conta';
  if (kind === 'cartao') for (const t of transactions) t.amount = -t.amount;

  return finish({ format: 'csv', kind, transactions, warnings });
}

function finish(s: Omit<ParsedStatement, 'periodStart' | 'periodEnd'>): ParsedStatement {
  const dates = s.transactions.map((t) => t.date).sort();
  s.transactions.sort((a, b) => a.date.localeCompare(b.date));
  return { ...s, periodStart: dates[0], periodEnd: dates[dates.length - 1] };
}
