import { daysBetween, parseISO, toISODate } from './dates';
import type { Cents, Goal, ISODate, ReserveWhere } from './types';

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

// ---------------------------------------------------------------------------
// Projeção de quanto uma meta vai render ("daqui a 5 meses terá X").
// ---------------------------------------------------------------------------

/**
 * IR da renda fixa tributada pela tabela regressiva, conforme o tempo de cada aplicação:
 * até 180 dias 22,5%; até 360, 20%; até 720, 17,5%; depois, 15%.
 */
export function irRegressive(days: number): number {
  if (days <= 180) return 0.225;
  if (days <= 360) return 0.2;
  if (days <= 720) return 0.175;
  return 0.15;
}

/** Rendimento bruto ao ano (fração), antes do IR. */
export function grossYearRate(where: ReserveWhere, r: Rates, pctCdi = 100): number {
  if (where === 'conta') return 0;
  if (where === 'poupanca') return poupancaYear(r);
  return (r.cdiYear / 100) * (pctCdi / 100);
}

/** Data `n` meses depois (mesmo dia; vira o último dia quando o mês é mais curto). */
export function addMonthsISO(date: ISODate, n: number): ISODate {
  const d = parseISO(date);
  const day = d.getDate();
  const target = new Date(d.getFullYear(), d.getMonth() + n, 1);
  const last = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
  target.setDate(Math.min(day, last));
  return toISODate(target);
}

export interface GrowthProjection {
  months: number;
  /** Dia da projeção. */
  date: ISODate;
  /** Dinheiro que entrou na meta: o guardado hoje + os aportes previstos até lá. */
  invested: Cents;
  /** Rendimento bruto no período. */
  grossGain: Cents;
  /** IR se resgatar nesse dia (só na renda fixa tributada). */
  tax: Cents;
  /** Rendimento depois do IR. */
  netGain: Cents;
  /** Quanto a meta terá: investido + rendimento líquido. */
  total: Cents;
  /** Ano líquido equivalente, para mostrar "≈ x% ao ano". */
  netYearApprox: number;
}

/**
 * Projeta uma meta: o que já está guardado e os aportes mensais previstos rendem juros compostos
 * mês a mês na classe onde o dinheiro está. O IR é calculado por aplicação, pelo tempo que cada uma
 * ficou (contando desde o dia em que entrou), como se tudo fosse resgatado no fim.
 * O rendimento passado não é somado: o app guarda o que entrou, não o extrato do investimento.
 * IOF (só nos primeiros 30 dias) fica de fora: é pequeno e some depois de um mês.
 */
export function projectGrowth(input: {
  lots: { date: ISODate; amount: Cents }[];
  monthly: Cents;
  where: ReserveWhere;
  pctCdi?: number;
  rates: Rates;
  from: ISODate;
  months: number;
}): GrowthProjection {
  const { where, rates, from, months } = input;
  const end = addMonthsISO(from, months);
  const rm = monthlyFromYear(grossYearRate(where, rates, input.pctCdi));
  const taxed = where === 'cdi';
  const all = [
    ...input.lots.filter((l) => l.amount > 0).map((l) => ({ ...l, grow: months })),
    ...Array.from({ length: input.monthly > 0 ? months : 0 }, (_, i) => ({
      date: addMonthsISO(from, i + 1),
      amount: input.monthly,
      grow: months - (i + 1),
    })),
  ];
  let invested = 0;
  let grossGain = 0;
  let tax = 0;
  for (const lot of all) {
    const gain = Math.round(lot.amount * (Math.pow(1 + rm, lot.grow) - 1));
    invested += lot.amount;
    grossGain += gain;
    if (taxed && gain > 0) tax += Math.round(gain * irRegressive(daysBetween(lot.date, end)));
  }
  const netGain = grossGain - tax;
  // Taxa ao ano já sem a parte do IR que coube neste prazo.
  const netYearApprox = yearFromMonthly(rm) * (grossGain > 0 ? netGain / grossGain : 1);
  return { months, date: end, invested, grossGain, tax, netGain, total: invested + netGain, netYearApprox };
}

/**
 * As "aplicações" de uma meta: cada aporte com a sua data, e o que já estava guardado no cadastro
 * (o que sobra do total) com a data de criação da meta.
 */
export function goalLots(goal: Pick<Goal, 'saved' | 'createdAt' | 'contributions'>): { date: ISODate; amount: Cents }[] {
  const fromContributions = goal.contributions.reduce((a, c) => a + c.amount, 0);
  const lots = goal.contributions.filter((c) => c.amount > 0).map((c) => ({ date: c.date, amount: c.amount }));
  // Resgates tiram das aplicações mais antigas primeiro.
  let withdrawn = -goal.contributions.filter((c) => c.amount < 0).reduce((a, c) => a + c.amount, 0);
  for (const l of lots) {
    const take = Math.min(l.amount, withdrawn);
    l.amount -= take;
    withdrawn -= take;
  }
  const initial = goal.saved - fromContributions;
  if (initial > 0) lots.unshift({ date: goal.createdAt, amount: initial });
  // "Já guardado" editado à mão para menos do que os aportes somam: o saldo da meta manda,
  // e o que sobra sai das aplicações mais antigas (senão o rendimento contaria dinheiro que não está lá).
  let excess = lots.reduce((a, l) => a + l.amount, 0) - Math.max(0, goal.saved);
  for (const l of lots) {
    if (excess <= 0) break;
    const take = Math.min(l.amount, excess);
    l.amount -= take;
    excess -= take;
  }
  return lots.filter((l) => l.amount > 0);
}

/** Projeção de uma meta onde o dinheiro está; sem "onde está" informado, nada a projetar. */
export function projectGoal(goal: Goal, rates: Rates, today: ISODate, months: number): GrowthProjection | null {
  if (!goal.reserveWhere || goal.kind === 'divida') return null;
  const lots = goalLots(goal);
  const room = Math.max(0, goal.target - goal.saved);
  // O aporte mensal para quando a meta é atingida.
  const monthly = room > 0 ? goal.monthlyContribution : 0;
  return projectGrowth({ lots, monthly, where: goal.reserveWhere, pctCdi: goal.reservePctCdi, rates, from: today, months });
}

export const WHERE_LABEL = LABEL;
