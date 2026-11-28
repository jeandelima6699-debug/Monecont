import { parseMoney } from '../money';
import { normalizeText } from '../text';
import type { ISODate } from '../types';
import { ImportError, type ParsedStatement, type ParsedTransaction } from './parsers';

/**
 * Lê o texto de um extrato ou fatura em PDF (já extraído, uma linha por linha visual).
 *
 * Não depende de um banco específico. Entende três jeitos comuns de montar o PDF:
 * - data em cada linha: "05/11/2026  PIX ENVIADO MARIA  -120,00  2.450,00"
 * - fatura de cartão com data curta: "29 OUT  Ifood *Restaurante  45,90"
 * - extrato agrupado por dia, com seções de entradas e saídas (ex.: Nubank conta):
 *   "05 NOV 2026  Total de entradas + 4.500,00" seguido das linhas do dia.
 *
 * O que ficar em dúvida vai para a revisão, como em qualquer importação.
 */

const MONTHS: Record<string, number> = {
  JAN: 1, FEV: 2, MAR: 3, ABR: 4, MAI: 5, JUN: 6, JUL: 7, AGO: 8, SET: 9, OUT: 10, NOV: 11, DEZ: 12,
  FEB: 2, APR: 4, MAY: 5, AUG: 8, SEP: 9, OCT: 10, DEC: 12,
};

/** Valor no formato brasileiro: 1.234,56 · -120,00 · R$ 45,90 · 89,90 D · − R$ 1.500,00 */
const MONEY_RE = /(?:^|\s)([-+−–]?\s?(?:R\$\s?)?[-+−–]?\d{1,3}(?:\.\d{3})*,\d{2})(\s?[DC])?(?=\s|$)/g;

const DATE_FULL = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})\b/;
const DATE_SHORT_NUM = /^(\d{1,2})\/(\d{1,2})\b(?![/.-]\d)/;
const DATE_SHORT_TXT = /^(\d{1,2})\s?(?:DE\s)?([A-Z]{3})[A-Z]*\.?(?:\s?(?:DE\s)?(\d{4}))?\b/;

/** Linhas que não são transações. */
const SKIP = /^(SALDO|S A L D O|SDO|TOTAL DA FATURA|TOTAL DE COMPRAS|TOTAL A PAGAR|PAGAMENTO MINIMO|VALOR MINIMO|LIMITE|ENCARGOS|JUROS DO ROTATIVO|DATA\b|LANCAMENTO|HISTORICO|DESCRICAO)/;
const ENTRADAS = /\bTOTAL DE ENTRADAS\b/;
const SAIDAS = /\bTOTAL DE SAIDAS\b/;
const CARD_WORDS = /\b(FATURA|VENCIMENTO DA FATURA|LIMITE DISPONIVEL|LIMITE TOTAL|PAGAMENTO MINIMO|CARTAO DE CREDITO)\b/;
/** Palavras que indicam dinheiro entrando, quando a linha não traz sinal. */
const INCOME_WORDS = /\b(RECEBID[OA]|RECEBIMENTO|SALARIO|PROVENTOS|CREDITO|DEPOSITO|ESTORNO|RENDIMENTOS?|REND PAGO|RESGATE|REEMBOLSO|DEVOLUCAO|DEVOLVID[OA]|TED RECEBIDA|DOC RECEBIDO|PIX RECEBIDO)\b/;
/** Na fatura, pagamentos e estornos reduzem o que se deve. */
const CARD_CREDIT_WORDS = /\b(PAGAMENTO|PAGTO|ESTORNO|CREDITO DE|AJUSTE A CREDITO|DEVOLUCAO)\b/;

interface DateHit {
  day: number;
  month: number;
  year?: number;
  rest: string;
}

function readDate(line: string): DateHit | null {
  let m = line.match(DATE_FULL);
  if (m) {
    const y = +m[3] < 100 ? +m[3] + 2000 : +m[3];
    return { day: +m[1], month: +m[2], year: y, rest: line.slice(m[0].length) };
  }
  m = line.match(DATE_SHORT_NUM);
  if (m && +m[2] >= 1 && +m[2] <= 12) return { day: +m[1], month: +m[2], rest: line.slice(m[0].length) };
  const up = normalizeText(line);
  m = up.match(DATE_SHORT_TXT);
  if (m && MONTHS[m[2]]) {
    // Recorta a mesma quantidade de palavras do texto original (o normalizado perde pontuação).
    const words = m[0].split(' ').length;
    const rest = line.trim().split(/\s+/).slice(words).join(' ');
    return { day: +m[1], month: MONTHS[m[2]], year: m[3] ? +m[3] : undefined, rest };
  }
  return null;
}

function iso(y: number, m: number, d: number): ISODate | null {
  const dt = new Date(y, m - 1, d);
  if (dt.getMonth() !== m - 1 || d < 1) return null;
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

/** Ano para datas sem ano: o mais recente que não passe da data de referência (com folga de 10 dias). */
function withYear(hit: DateHit, ref: ISODate): ISODate | null {
  if (hit.year) return iso(hit.year, hit.month, hit.day);
  const refYear = +ref.slice(0, 4);
  const limit = new Date(+ref.slice(0, 4), +ref.slice(5, 7) - 1, +ref.slice(8, 10) + 10);
  for (const y of [refYear + 1, refYear, refYear - 1]) {
    const d = iso(y, hit.month, hit.day);
    if (d && new Date(y, hit.month - 1, hit.day) <= limit) return d;
  }
  return null;
}

interface Money {
  value: number;
  signed: boolean;
  index: number;
  length: number;
}

function moneyTokens(text: string): Money[] {
  const out: Money[] = [];
  for (const m of text.matchAll(MONEY_RE)) {
    const raw = m[1].replace(/[−–]/g, '-').replace(/\s/g, '');
    const dc = m[2]?.trim();
    const v = parseMoney(raw + (dc ? dc : ''), ',');
    if (v === null) continue;
    const signed = /^[-+]|R\$[-+]/.test(raw) || !!dc;
    out.push({ value: v, signed, index: m.index ?? 0, length: m[0].length });
  }
  return out;
}

/** Data de referência para completar o ano: a maior data completa do documento, ou hoje. */
function referenceDate(lines: string[], todayISO: ISODate): ISODate {
  let best: ISODate | null = null;
  for (const l of lines) {
    for (const m of l.matchAll(/\b(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})\b/g)) {
      const d = iso(+m[3], +m[2], +m[1]);
      if (d && d <= todayISO.replace(/^(\d{4})/, (y) => String(+y + 1)) && (!best || d > best)) best = d;
    }
    const t = normalizeText(l).match(/\b(\d{1,2}) (?:DE )?([A-Z]{3})[A-Z]* (?:DE )?(\d{4})\b/);
    if (t && MONTHS[t[2]]) {
      const d = iso(+t[3], MONTHS[t[2]], +t[1]);
      if (d && (!best || d > best)) best = d;
    }
  }
  return best && best < todayISO ? todayISO : (best ?? todayISO);
}

export function parsePdfText(text: string, todayISO: ISODate): ParsedStatement {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.replace(/\s+/g, ' ').trim())
    .filter(Boolean);
  if (!lines.length) {
    throw new ImportError('Este PDF não tem texto para ler. Se ele for uma foto ou digitalização, exporte o extrato em OFX ou CSV no app do banco.');
  }

  const whole = normalizeText(lines.slice(0, 40).join(' '));
  const isCard = CARD_WORDS.test(whole) && !/\bEXTRATO DE CONTA\b|\bCONTA CORRENTE\b/.test(whole);
  const ref = referenceDate(lines, todayISO);

  interface Candidate {
    date: ISODate;
    description: string;
    money: Money;
    section: 1 | -1 | 0;
  }
  const candidates: Candidate[] = [];
  let currentDate: ISODate | null = null;
  let section: 1 | -1 | 0 = 0;
  let future = 0;

  for (const line of lines) {
    const up = normalizeText(line);
    const hit = readDate(line);
    let rest = line;
    if (hit) {
      const d = withYear(hit, ref);
      if (!d) continue;
      currentDate = d;
      rest = hit.rest.trim();
    }
    const restUp = normalizeText(rest);

    // Cabeçalho de seção do dia (Nubank e parecidos).
    if (ENTRADAS.test(up)) {
      section = 1;
      continue;
    }
    if (SAIDAS.test(up)) {
      section = -1;
      continue;
    }
    if (!currentDate || !rest || SKIP.test(restUp)) continue;

    const tokens = moneyTokens(rest);
    if (!tokens.length) continue;
    // O valor é o primeiro número de dinheiro depois da descrição; os seguintes costumam ser saldo.
    // Linha só com data e valor (sem descrição) é o saldo do dia: fica de fora.
    const tk = tokens[0];
    const description = rest
      .slice(0, tk.index)
      .replace(/\s*R\$\s*$/, '')
      .replace(/[-–—|]+\s*$/, '')
      .trim();
    if (!description || description.length < 2) continue;
    if (SKIP.test(normalizeText(description))) continue;
    if (tk.value === 0) continue;
    // Lançamento futuro (agendado, salário que ainda vai cair): entra quando acontecer.
    if (currentDate > todayISO) {
      future++;
      continue;
    }
    candidates.push({ date: currentDate, description, money: tk, section });
  }

  // Extratos que marcam as saídas com "-" (Itaú, Bradesco, Santander...) deixam as entradas sem sinal.
  const marksDebits = candidates.some((c) => c.money.signed && c.money.value < 0);

  const transactions: ParsedTransaction[] = candidates.map((c) => {
    const descUp = normalizeText(c.description);
    let amount = c.money.value;
    if (isCard) {
      // Na fatura: compra é gasto (negativo); pagamento/estorno é crédito (positivo).
      const credit = (c.money.signed && c.money.value < 0) || CARD_CREDIT_WORDS.test(descUp);
      amount = credit ? Math.abs(c.money.value) : -Math.abs(c.money.value);
    } else if (!c.money.signed) {
      const positive = c.section === 1 || (c.section === 0 && (marksDebits || INCOME_WORDS.test(descUp)));
      amount = positive ? Math.abs(c.money.value) : -Math.abs(c.money.value);
    }
    return { date: c.date, description: c.description, amount };
  });

  if (!transactions.length) {
    throw new ImportError(
      'Abri o PDF, mas não reconheci as transações neste modelo. Mande este tipo de extrato para a gente calibrar, e por enquanto use OFX ou CSV.',
    );
  }

  const dates = transactions.map((t) => t.date).sort();
  transactions.sort((a, b) => a.date.localeCompare(b.date));
  return {
    format: 'pdf',
    kind: isCard ? 'cartao' : 'conta',
    transactions,
    periodStart: dates[0],
    periodEnd: dates[dates.length - 1],
    warnings: [
      'PDF lido pelo texto da página. Confira os valores antes de salvar.',
      ...(future ? [`${future} lançamento(s) futuro(s) ficaram de fora: entram quando acontecerem.`] : []),
    ],
  };
}
