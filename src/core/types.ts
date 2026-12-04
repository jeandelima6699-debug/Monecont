/**
 * Modelo de dados do Monecont.
 *
 * Regras gerais:
 * - Valores monetários são sempre inteiros em centavos (`Cents`). Nunca usar float para dinheiro.
 * - Despesas são negativas, receitas positivas.
 * - Datas são strings ISO `YYYY-MM-DD`; meses são `YYYY-MM`.
 */

export type ID = string;
export type Cents = number;
export type ISODate = string;
export type MonthKey = string;

export type Objective = 'sair_dividas' | 'reserva' | 'comprar' | 'investir' | 'controle';
export type BudgetMode = 'simples' | 'envelopes' | 'base_zero';

export interface Profile {
  /** Como a pessoa quer ser chamada (apelido). É o nome que aparece no app. */
  name: string;
  /** Nome completo, pedido ao criar a conta. */
  fullName?: string;
  objective: Objective;
  budgetMode: BudgetMode;
  onboarded: boolean;
  createdAt: ISODate;
}

export type AccountKind = 'corrente' | 'poupanca' | 'carteira' | 'beneficio';

export interface Account {
  id: ID;
  name: string;
  kind: AccountKind;
  initialBalance: Cents;
  /**
   * Dia em que a pessoa informou o saldo (cadastro ou correção). Lançamentos de antes
   * desse dia podem já estar dentro do saldo informado. Sem o campo, vale o dia do cadastro.
   */
  since?: ISODate;
  /** Banco ou carteira (id de `BANKS`). */
  bank?: string;
}

export interface Card {
  id: ID;
  name: string;
  limit: Cents;
  /** Dia em que a fatura fecha. Compras depois desse dia vão para a fatura seguinte. */
  closingDay: number;
  /** Dia de vencimento da fatura. */
  dueDay: number;
  color: string;
  /** Banco emissor (id de `BANKS`). */
  bank?: string;
  /** Faturas marcadas como pagas (mês de vencimento). */
  paidInvoices: MonthKey[];
}

/**
 * Grupo define como a categoria entra nos cálculos:
 * - essencial / estilo: gasto do dia a dia
 * - renda: entradas
 * - movimentacao: dinheiro que só muda de lugar (pagamento de fatura, aplicação, transferência).
 *   Fica fora de "gastos" para não contar duas vezes.
 */
export type CategoryGroup = 'essencial' | 'estilo' | 'renda' | 'movimentacao';

export interface Category {
  id: ID;
  name: string;
  group: CategoryGroup;
  icon: string;
  color: string;
  /** Referência de peso máximo saudável na renda (0–1), usada pelo consultor. */
  reference?: number;
}

export type TransactionSource = 'manual' | 'importacao' | 'openfinance';

export interface Transaction {
  id: ID;
  date: ISODate;
  description: string;
  amount: Cents;
  categoryId: ID;
  accountId?: ID;
  cardId?: ID;
  source: TransactionSource;
  /** Impressão digital usada para não duplicar ao reimportar extratos. */
  fingerprint: string;
  /** Recorrência (despesa/receita fixa) a que esta transação pertence. */
  recurrenceId?: ID;
  /** Conta avulsa paga por este lançamento ("Paguei" em Contas a pagar). */
  billId?: ID;
  /** Fatura de cartão paga por este lançamento. */
  invoice?: { cardId: ID; month: MonthKey };
  /** Dinheiro guardado (negativo) ou resgatado (positivo) numa meta. */
  goalId?: ID;
  /** Parcela de um parcelamento. O dinheiro das parcelas é contado pelo plano, não pela transação. */
  installment?: { planId: ID; number: number; total: number };
  /**
   * Lançamento de antes do dia em que o saldo da conta foi informado, que já estava
   * dentro desse saldo: aparece no extrato e nos gastos, mas não mexe no saldo de novo.
   */
  inOpeningBalance?: boolean;
  /** Categoria sugerida com baixa confiança: aparece na revisão. */
  needsReview?: boolean;
  importId?: ID;
  tags?: string[];
}

export type RecurrenceKind = 'despesa' | 'receita';

export interface Recurrence {
  id: ID;
  name: string;
  kind: RecurrenceKind;
  /** Valor esperado (negativo para despesa). Para contas variáveis é a média. */
  amount: Cents;
  dayOfMonth: number;
  categoryId: ID;
  /** Chave do estabelecimento usada para ligar transações a esta recorrência. */
  matchKey: string;
  variable: boolean;
  active: boolean;
  accountId?: ID;
  cardId?: ID;
  reminderDaysBefore: number;
  /** Ocorrências marcadas como pagas manualmente, por mês. */
  paidMonths: MonthKey[];
}

export interface InstallmentPlan {
  id: ID;
  cardId: ID;
  description: string;
  categoryId: ID;
  installmentAmount: Cents; // negativo
  total: number;
  /** Mês de vencimento da fatura com a parcela 1. */
  firstDueMonth: MonthKey;
  /** Valor da compra (positivo, apenas informativo). */
  purchaseTotal: Cents;
  createdAt: ISODate;
}

export interface Bill {
  id: ID;
  name: string;
  amount: Cents; // negativo
  dueDate: ISODate;
  categoryId: ID;
  paid: boolean;
  paidAt?: ISODate;
  reminderDaysBefore: number;
  barcode?: string;
}

export type GoalKind = 'reserva' | 'divida' | 'compra' | 'viagem' | 'aposentadoria' | 'outra';

export interface Goal {
  id: ID;
  name: string;
  kind: GoalKind;
  target: Cents;
  saved: Cents;
  monthlyContribution: Cents;
  deadline?: MonthKey;
  createdAt: ISODate;
  /** Para dívidas: juros ao mês em %. Usado em bola de neve / avalanche. */
  interestRate?: number;
  contributions: { date: ISODate; amount: Cents }[];
  /** Para a reserva: onde o dinheiro está guardado (tela Reserva x CDI). */
  reserveWhere?: ReserveWhere;
  /** Quanto do CDI rende, em %, quando está num pós-fixado ou isento. */
  reservePctCdi?: number;
}

export type ReserveWhere = 'conta' | 'poupanca' | 'cdi' | 'isento';

export interface CategoryRule {
  matchKey: string;
  categoryId: ID;
}

export interface ImportRecord {
  id: ID;
  fileName: string;
  format: 'ofx' | 'csv' | 'pdf';
  importedAt: string;
  total: number;
  added: number;
  duplicates: number;
  periodStart?: ISODate;
  periodEnd?: ISODate;
}

export type Medal = 'ouro' | 'prata' | 'bronze';

/** Desafio de 30 dias que a pessoa começou. */
export interface ChallengeRun {
  id: string;
  startedAt: ISODate;
  /** Preenchido quando os 30 dias acabam e o broche é entregue. */
  finishedAt?: ISODate;
  medal?: Medal | null;
}

export interface Progress {
  xp: number;
  /** Desafios de 30 dias (em andamento e terminados). */
  challenges?: ChallengeRun[];
  /** Missões concluídas: `${missionId}@${weekKey}`. */
  completedMissions: string[];
  achievements: { id: string; unlockedAt: ISODate }[];
  /** Semanas (YYYY-Www) em que a pessoa organizou as finanças. */
  organizedWeeks: string[];
}

export interface FinanceState {
  profile: Profile;
  accounts: Account[];
  cards: Card[];
  categories: Category[];
  transactions: Transaction[];
  recurrences: Recurrence[];
  plans: InstallmentPlan[];
  bills: Bill[];
  goals: Goal[];
  rules: CategoryRule[];
  imports: ImportRecord[];
  progress: Progress;
}
