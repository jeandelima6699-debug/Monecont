import type { Cents, ISODate, ReserveWhere } from './types';

/**
 * Reserva x CDI: quanto a reserva rende onde está e quanto renderia em outras classes.
 *
 * Só classes de investimento (conta parada, poupança, pós-fixado a 100% do CDI, isento de IR),
 * nunca um produto específico: indicar produto exige registro na CVM (Res. 19/2021).
 * Taxas vêm do Banco Central (API SGS, pública). Cálculo determinístico; a IA só explica.
 */

export interface Rates {
  /** CDI ao ano, em % (série 4389). */
  cdiYear: number;
  /** Selic meta ao ano, em % (série 432). */
  selicYear: number;
  /** TR do mês, em % (série 226). */
  trMonth: number;
  /** Data da taxa mais recente. */
  date: ISODate;
  /** false quando são as taxas guardadas no app (sem internet). */
  live: boolean;
}

/** Taxas de 01/12/2026, usadas se o Banco Central não responder. */
export const FALLBACK_RATES: Rates = { cdiYear: 13.65, selicYear: 13.75, trMonth: 0.169, date: '2026-12-01', live: false };

/** IR sobre o rendimento de quem deixa mais de 2 anos (renda fixa tributada). */
export const IR_LONG_TERM = 0.15;

const monthlyFromYear = (y: number) => Math.pow(1 + y, 1 / 12) - 1;
const yearFromMonthly = (m: number) => Math.pow(1 + m, 12) - 1;

/**
 * Poupança: com a Selic acima de 8,5% ao ano rende 0,5% ao mês + TR;
 * abaixo disso, 70% da Selic + TR.
 */
export function poupancaYear(r: Pick<Rates, 'selicYear' | 'trMonth'>): number {
  const base = r.selicYear > 8.5 ? 0.005 : monthlyFromYear((0.7 * r.selicYear) / 100);
  return yearFromMonthly(base + r.trMonth / 100);
}

/** Rendimento líquido ao ano (fração), já sem IR quando há. */
export function netYearRate(where: ReserveWhere, r: Rates, pctCdi = 100): number {
  const cdi = r.cdiYear / 100;
  switch (where) {
    case 'conta':
      return 0;
    case 'poupanca':
      return poupancaYear(r);
    case 'cdi':
      return cdi * (pctCdi / 100) * (1 - IR_LONG_TERM);
    case 'isento':
      return cdi * (pctCdi / 100);
  }
}

export interface ReserveOption {
  where: ReserveWhere;
  label: string;
  pctCdi?: number;
  netYear: number;
  gainYear: Cents;
  gainMonth: Cents;
  note: string;
  /** Saque em até 1 dia útil (o que a reserva de emergência precisa). */
  liquid: boolean;
}

const LABEL: Record<ReserveWhere, string> = {
  conta: 'Parado na conta',
  poupanca: 'Poupança',
  cdi: 'Pós-fixado com liquidez diária',
  isento: 'Isento de IR (LCI/LCA)',
};

const NOTE: Record<ReserveWhere, string> = {
  conta: 'Dinheiro parado perde para a inflação todo mês.',
  poupanca: 'Isenta de IR e com saque a qualquer hora, mas rende menos que o CDI com a Selic alta.',
  cdi: 'Ex.: CDB de liquidez diária ou Tesouro Selic. Saque em até 1 dia útil. IR de 15% sobre o ganho depois de 2 anos (mais nos primeiros meses).',
  isento: 'Sem IR, mas costuma ter carência (90 dias ou mais). Bom para a parte da reserva que você não vai mexer tão cedo.',
};

export function reserveOption(amount: Cents, where: ReserveWhere, r: Rates, pctCdi?: number): ReserveOption {
  const pct = where === 'cdi' ? (pctCdi ?? 100) : where === 'isento' ? (pctCdi ?? 90) : undefined;
  const netYear = netYearRate(where, r, pct);
  return {
    where,
    label: LABEL[where],
    pctCdi: pct,
    netYear,
    gainYear: Math.round(amount * netYear),
    gainMonth: Math.round(amount * monthlyFromYear(netYear)),
    note: NOTE[where],
    liquid: where !== 'isento',
  };
}

export interface ReserveComparison {
  current: ReserveOption;
  /** Classes para comparar (sem a conta parada). */
  options: ReserveOption[];
  /** Melhor opção com saque em 1 dia útil: é a que a reserva de emergência pede. */
  best: ReserveOption;
  /** Quanto deixa de ganhar por ano em relação à melhor opção (≥ 0). */
  missedYear: Cents;
  missedMonth: Cents;
}

export function compareReserve(amount: Cents, current: { where: ReserveWhere; pctCdi?: number }, r: Rates): ReserveComparison {
  const cur = reserveOption(amount, current.where, r, current.pctCdi);
  const options = (['poupanca', 'cdi', 'isento'] as ReserveWhere[]).map((w) => reserveOption(amount, w, r));
  const best = [...options, cur].filter((o) => o.liquid || o === cur).reduce((a, b) => (b.netYear > a.netYear ? b : a));
  return {
    current: cur,
    options,
    best,
    missedYear: Math.max(0, best.gainYear - cur.gainYear),
    missedMonth: Math.max(0, best.gainMonth - cur.gainMonth),
  };
}

/** Lê a resposta da API SGS do Banco Central: [{ data: "dd/mm/aaaa", valor: "13.65" }]. */
export function parseSgs(json: unknown): { date: ISODate; value: number } | null {
  if (!Array.isArray(json) || !json.length) return null;
  const last = json[json.length - 1] as { data?: string; valor?: string };
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(last?.data ?? '');
  const value = Number(last?.valor);
  if (!m || !Number.isFinite(value)) return null;
  return { date: `${m[3]}-${m[2]}-${m[1]}`, value };
}
