import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import {
  applyImport as applyImportCore,
  challengesToFinish,
  MEDAL_XP,
  bestRecurrenceFor,
  createPlanForPurchase,
  dateInMonth,
  emptyState,
  fingerprintManual,
  learnRule,
  matchRecurrence,
  merchantKey,
  missionKey,
  newAchievements,
  reconcileRecurrences,
  refreshCategoryColors,
  paymentTransactions,
  removeTransaction,
  contributeToGoal,
  editGoalSaved,
  repairGoalHistory,
  recurrenceFromEntry,
  unmarkPayment,
  today,
  weekKey,
  XP,
  type Account,
  type Bill,
  type Card,
  type Cents,
  type FinanceState,
  type Goal,
  type ReserveWhere,
  type ID,
  type ImportPreview,
  type ISODate,
  type MonthKey,
  type Objective,
  type PaymentRef,
  type Recurrence,
  type RecurrenceSuggestion,
  type Transaction,
} from '@/core';

export const newId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

export interface NewTransaction {
  date: ISODate;
  description: string;
  amount: Cents;
  categoryId: ID;
  accountId?: ID;
  cardId?: ID;
  /** Compra parcelada no cartão: cria um plano de parcelamento. */
  installments?: number;
  /** "Repete todo mês": vira despesa/receita fixa (ex.: salário, aluguel). */
  repeatMonthly?: boolean;
  /** Data anterior ao saldo informado e o dinheiro já estava nesse saldo: não mexe no saldo de novo. */
  inOpeningBalance?: boolean;
}

export interface Celebration {
  title: string;
  body: string;
  xp: number;
}

interface Actions {
  hydrated: boolean;
  /** Fila de comemorações (conquistas, missões) para a interface mostrar. */
  celebrations: Celebration[];
  dismissCelebration: () => void;

  completeOnboarding: (args: {
    name: string;
    fullName?: string;
    objective: Objective;
    accounts: Omit<Account, 'id'>[];
    cards: Omit<Card, 'id' | 'paidInvoices'>[];
    /** Renda mensal fixa (salário) e o dia em que cai. Vai para a primeira conta. */
    income?: { amount: Cents; day: number };
  }) => void;
  resetAll: () => void;
  /** Troca todos os dados pelos de um backup já validado. */
  restoreBackup: (state: FinanceState) => void;
  setObjective: (o: Objective) => void;

  addTransaction: (t: NewTransaction) => void;
  updateTransaction: (id: ID, patch: Partial<Omit<Transaction, 'id'>>) => void;
  /** Apaga o lançamento e desfaz o que ele marcou como pago; `withRecurrence` apaga também a fixa ligada. */
  deleteTransaction: (id: ID, opts?: { withRecurrence?: boolean; withInvoicePayment?: boolean }) => void;
  confirmReview: (id: ID, categoryId?: ID) => void;

  upsertAccount: (a: Omit<Account, 'id'> & { id?: ID }) => void;
  deleteAccount: (id: ID) => void;
  upsertCard: (c: Omit<Card, 'id' | 'paidInvoices'> & { id?: ID }) => void;
  deleteCard: (id: ID) => void;
  markInvoicePaid: (cardId: ID, month: MonthKey, amount: Cents) => void;
  deletePlan: (id: ID) => void;

  upsertRecurrence: (r: Omit<Recurrence, 'id' | 'paidMonths' | 'matchKey' | 'active'> & { id?: ID; matchKey?: string; active?: boolean }) => void;
  deleteRecurrence: (id: ID) => void;
  markRecurrencePaid: (id: ID, month: MonthKey) => void;

  upsertBill: (b: Omit<Bill, 'id' | 'paid'> & { id?: ID; paid?: boolean }) => void;
  /** `withPayment`: conta já paga, apaga também o lançamento do pagamento (o dinheiro volta para a conta). */
  deleteBill: (id: ID, opts?: { withPayment?: boolean }) => void;
  markBillPaid: (id: ID) => void;
  /** Desfaz o "Paguei": apaga o lançamento do pagamento e a conta volta para "a pagar". */
  unmarkPaid: (ref: PaymentRef) => { removed: number; fromStatement: boolean };

  upsertGoal: (g: Omit<Goal, 'id' | 'createdAt' | 'contributions' | 'saved'> & { id?: ID; saved?: Cents }) => void;
  /** Onde a reserva está guardada (tela Reserva x CDI). */
  setReserveWhere: (goalId: ID, where: ReserveWhere, pctCdi?: number) => void;
  deleteGoal: (id: ID) => void;
  /** Guarda na meta tirando da conta (padrão: a primeira). `null` = guardado fora das contas, só a meta muda. */
  contributeGoal: (id: ID, amount: Cents, accountId?: ID | null) => void;

  applyImport: (preview: ImportPreview, accepted: RecurrenceSuggestion[]) => void;
  completeMission: (id: string, xp: number, title: string) => void;
  /** Confere conquistas novas (e broches de desafios que terminaram) e comemora. */
  checkAchievements: () => void;
  /** Começa um desafio de 30 dias (se ele não estiver em andamento). */
  startChallenge: (id: string) => void;
  /** Desiste de um desafio em andamento, sem penalidade. */
  stopChallenge: (id: string) => void;
}

export type FinanceStore = FinanceState & Actions;

const initial = emptyState(today());

/** Soma XP e marca a semana como organizada (primeira ação da semana vale bônus). */
function progressFor(s: FinanceState, xp: number) {
  const week = weekKey(today());
  const organized = s.progress.organizedWeeks.includes(week);
  return {
    ...s.progress,
    xp: s.progress.xp + xp + (organized ? 0 : XP.organizedWeek),
    organizedWeeks: organized ? s.progress.organizedWeeks : [...s.progress.organizedWeeks, week],
  };
}

function firstAccountId(s: FinanceState): ID | undefined {
  return s.accounts[0]?.id;
}

export const useFinance = create<FinanceStore>()(
  persist(
    (set, get) => ({
      ...initial,
      hydrated: false,
      celebrations: [],
      dismissCelebration: () => set((s) => ({ celebrations: s.celebrations.slice(1) })),

      completeOnboarding: ({ name, fullName, objective, accounts, cards, income }) =>
        set((s) => {
          const accs = accounts.map((a) => ({ ...a, id: newId() }));
          const salary: Recurrence[] =
            income && income.amount > 0
              ? [
                  {
                    ...recurrenceFromEntry({
                      description: 'Salário',
                      amount: Math.abs(income.amount),
                      date: dateInMonth(today().slice(0, 7), income.day),
                      categoryId: 'salario',
                      accountId: accs[0]?.id,
                    }),
                    id: newId(),
                    paidMonths: [],
                  },
                ]
              : [];
          return {
            profile: { ...s.profile, name, fullName: fullName || s.profile.fullName, objective, onboarded: true, createdAt: today() },
            accounts: accs,
            cards: cards.map((c) => ({ ...c, id: newId(), paidInvoices: [] })),
            recurrences: [...s.recurrences, ...salary],
          };
        }),

      restoreBackup: (state) => set(() => ({ ...repairGoalHistory(refreshCategoryColors(reconcileRecurrences(state).state)), celebrations: [] })),
      resetAll: () => set(() => ({ ...emptyState(today()), celebrations: [] })),
      setObjective: (objective) => set((s) => ({ profile: { ...s.profile, objective } })),

      addTransaction: (t) =>
        set((s) => {
          const card = t.cardId ? s.cards.find((c) => c.id === t.cardId) : undefined;
          if (card && t.installments && t.installments > 1) {
            const plan = createPlanForPurchase({
              id: newId(),
              card,
              description: t.description,
              categoryId: t.categoryId,
              total: Math.abs(t.amount),
              installments: t.installments,
              purchaseDate: t.date,
            });
            return { plans: [...s.plans, plan], progress: progressFor(s, 5) };
          }
          const id = newId();
          const owner = t.cardId ? `card:${t.cardId}` : `acc:${t.accountId ?? ''}`;
          const draft: Transaction = {
            id,
            date: t.date,
            description: t.description,
            amount: t.amount,
            categoryId: t.categoryId,
            accountId: t.cardId ? undefined : t.accountId,
            cardId: t.cardId,
            source: 'manual',
            fingerprint: fingerprintManual(owner, id),
            ...(t.inOpeningBalance && !t.cardId ? { inOpeningBalance: true } : {}),
          };
          // A fixa já paga no mês (pelo extrato ou pelo "Paguei") não recebe um segundo pagamento por semelhança.
          const taken = new Set(s.transactions.filter((x) => x.recurrenceId).map((x) => `${x.recurrenceId}|${x.date.slice(0, 7)}`));
          const matched = bestRecurrenceFor(draft, s.recurrences, s.categories, taken) ?? matchRecurrence(t, s.recurrences);
          const created: Recurrence | undefined =
            !matched && t.repeatMonthly ? { ...recurrenceFromEntry(t), id: newId(), paidMonths: [] } : undefined;
          const rec = matched ?? created;
          const tx: Transaction = { ...draft, recurrenceId: rec?.id };
          return {
            transactions: [tx, ...s.transactions].sort((a, b) => b.date.localeCompare(a.date)),
            recurrences: created ? [...s.recurrences, created] : s.recurrences,
            progress: progressFor(s, 5),
          };
        }),

      updateTransaction: (id, patch) =>
        set((s) => {
          const old = s.transactions.find((t) => t.id === id);
          if (!old) return {};
          const rules = patch.categoryId && patch.categoryId !== old.categoryId ? learnRule(s.rules, old.description, patch.categoryId) : s.rules;
          return {
            rules,
            transactions: s.transactions
              .map((t) => (t.id === id ? { ...t, ...patch, needsReview: undefined } : t))
              .sort((a, b) => b.date.localeCompare(a.date)),
          };
        }),

      deleteTransaction: (id, opts) =>
        set((s) => {
          const next = removeTransaction(s, id, opts);
          return { transactions: next.transactions, recurrences: next.recurrences, bills: next.bills, cards: next.cards };
        }),

      confirmReview: (id, categoryId) =>
        set((s) => {
          const old = s.transactions.find((t) => t.id === id);
          if (!old) return {};
          const cat = categoryId ?? old.categoryId;
          // Aplica a mesma categoria a todas as transações do mesmo estabelecimento ainda em revisão.
          const key = merchantKey(old.description);
          return {
            rules: learnRule(s.rules, old.description, cat),
            transactions: s.transactions.map((t) =>
              t.id === id || (t.needsReview && merchantKey(t.description) === key) ? { ...t, categoryId: cat, needsReview: undefined } : t,
            ),
            progress: progressFor(s, XP.review),
          };
        }),

      upsertAccount: (a) =>
        set((s) => ({
          // `since`: o dia em que o saldo foi informado. Muda no cadastro e quando o saldo é corrigido.
          accounts: a.id
            ? s.accounts.map((x) =>
                x.id === a.id ? { ...x, ...a, id: x.id, since: a.initialBalance !== x.initialBalance ? today() : (x.since ?? s.profile.createdAt) } : x,
              )
            : [...s.accounts, { ...a, id: newId(), since: today() }],
        })),
      deleteAccount: (id) => set((s) => ({ accounts: s.accounts.filter((a) => a.id !== id) })),

      upsertCard: (c) =>
        set((s) => ({
          cards: c.id
            ? s.cards.map((x) => (x.id === c.id ? { ...x, ...c, id: x.id } : x))
            : [...s.cards, { ...c, id: newId(), paidInvoices: [] }],
        })),
      deleteCard: (id) =>
        set((s) => ({ cards: s.cards.filter((c) => c.id !== id), plans: s.plans.filter((p) => p.cardId !== id) })),

      markInvoicePaid: (cardId, month, amount) =>
        set((s) => {
          const card = s.cards.find((c) => c.id === cardId);
          if (!card) return {};
          const acc = firstAccountId(s);
          const id = newId();
          const tx: Transaction | null = acc
            ? {
                id,
                date: today(),
                description: `Pagamento fatura ${card.name}`,
                amount: -Math.abs(amount),
                categoryId: 'fatura',
                accountId: acc,
                source: 'manual',
                fingerprint: fingerprintManual(`acc:${acc}`, id),
                invoice: { cardId, month },
              }
            : null;
          return {
            cards: s.cards.map((c) => (c.id === cardId ? { ...c, paidInvoices: [...c.paidInvoices, month] } : c)),
            transactions: tx ? [tx, ...s.transactions] : s.transactions,
            progress: progressFor(s, XP.billPaid),
          };
        }),
      deletePlan: (id) => set((s) => ({ plans: s.plans.filter((p) => p.id !== id) })),

      upsertRecurrence: (r) =>
        set((s) => {
          const matchKey = r.matchKey ?? merchantKey(r.name);
          if (r.id) {
            const edited = s.recurrences.map((x) => (x.id === r.id ? { ...x, ...r, matchKey, id: x.id } : x));
            const { state } = reconcileRecurrences({ ...s, recurrences: edited });
            return { recurrences: state.recurrences, transactions: state.transactions };
          }
          const rec: Recurrence = { ...r, id: newId(), matchKey, active: r.active ?? true, paidMonths: [] };
          // Reconhece no extrato já importado os pagamentos desta fixa (pelo nome ou por valor e dia)
          // e junta com uma fixa igual que o extrato já tinha encontrado.
          const { state } = reconcileRecurrences({ ...s, recurrences: [...s.recurrences, rec] });
          return { recurrences: state.recurrences, transactions: state.transactions };
        }),
      deleteRecurrence: (id) =>
        set((s) => ({
          recurrences: s.recurrences.filter((r) => r.id !== id),
          transactions: s.transactions.map((t) => (t.recurrenceId === id ? { ...t, recurrenceId: undefined } : t)),
        })),
      markRecurrencePaid: (id, month) =>
        set((s) => {
          const r = s.recurrences.find((x) => x.id === id);
          if (!r) return {};
          const txId = newId();
          const owner = r.cardId ? `card:${r.cardId}` : `acc:${r.accountId ?? firstAccountId(s) ?? ''}`;
          const date = month === today().slice(0, 7) ? today() : dateInMonth(month, r.dayOfMonth);
          const tx: Transaction = {
            id: txId,
            date,
            description: r.name,
            amount: r.amount,
            categoryId: r.categoryId,
            accountId: r.cardId ? undefined : (r.accountId ?? firstAccountId(s)),
            cardId: r.cardId,
            source: 'manual',
            fingerprint: fingerprintManual(owner, txId),
            recurrenceId: r.id,
          };
          return {
            recurrences: s.recurrences.map((x) => (x.id === id ? { ...x, paidMonths: [...x.paidMonths, month] } : x)),
            transactions: [tx, ...s.transactions].sort((a, b) => b.date.localeCompare(a.date)),
            progress: progressFor(s, XP.billPaid),
          };
        }),

      upsertBill: (b) =>
        set((s) => {
          if (!b.id) return { bills: [...s.bills, { ...b, id: newId(), paid: b.paid ?? false }] };
          // Conta já paga: o lançamento do pagamento acompanha nome, valor e categoria corrigidos.
          const paidWith = new Set(paymentTransactions(s, { kind: 'conta', refId: b.id, month: '' }).map((t) => t.id));
          return {
            bills: s.bills.map((x) => (x.id === b.id ? { ...x, ...b, id: x.id } : x)),
            transactions: paidWith.size
              ? s.transactions.map((t) =>
                  paidWith.has(t.id) ? { ...t, description: b.name, amount: b.amount, categoryId: b.categoryId, billId: b.id } : t,
                )
              : s.transactions,
          };
        }),
      deleteBill: (id, opts) =>
        set((s) => {
          const payments = opts?.withPayment ? new Set(paymentTransactions(s, { kind: 'conta', refId: id, month: '' }).map((t) => t.id)) : new Set<ID>();
          return {
            bills: s.bills.filter((b) => b.id !== id),
            transactions: payments.size ? s.transactions.filter((t) => !payments.has(t.id)) : s.transactions,
          };
        }),
      unmarkPaid: (ref) => {
        const s = get();
        const r = unmarkPayment(s, ref);
        if (r.fromStatement) return { removed: 0, fromStatement: true };
        set({
          transactions: r.state.transactions,
          recurrences: r.state.recurrences,
          bills: r.state.bills,
          cards: r.state.cards,
          // O XP do "Paguei" sai junto: marcar e desmarcar não rende pontos.
          progress: { ...s.progress, xp: Math.max(0, s.progress.xp - XP.billPaid) },
        });
        return { removed: r.removed.length, fromStatement: false };
      },
      markBillPaid: (id) =>
        set((s) => {
          const b = s.bills.find((x) => x.id === id);
          if (!b) return {};
          const acc = firstAccountId(s);
          const txId = newId();
          const tx: Transaction = {
            id: txId,
            date: today(),
            description: b.name,
            amount: b.amount,
            categoryId: b.categoryId,
            accountId: acc,
            source: 'manual',
            fingerprint: fingerprintManual(`acc:${acc ?? ''}`, txId),
            billId: b.id,
          };
          return {
            bills: s.bills.map((x) => (x.id === id ? { ...x, paid: true, paidAt: today() } : x)),
            transactions: [tx, ...s.transactions].sort((a, b) => b.date.localeCompare(a.date)),
            progress: progressFor(s, XP.billPaid),
          };
        }),

      upsertGoal: (g) =>
        set((s) => ({
          goals: g.id
            ? s.goals.map((x) => (x.id === g.id ? editGoalSaved({ ...x, ...g, id: x.id, saved: x.saved }, g.saved ?? x.saved) : x))
            : [...s.goals, { ...g, id: newId(), saved: g.saved ?? 0, createdAt: today(), contributions: [] }],
        })),
      setReserveWhere: (goalId, where, pctCdi) =>
        set((s) => ({ goals: s.goals.map((g) => (g.id === goalId ? { ...g, reserveWhere: where, reservePctCdi: pctCdi } : g)) })),
      deleteGoal: (id) => set((s) => ({ goals: s.goals.filter((g) => g.id !== id) })),
      contributeGoal: (id, amount, accountId) =>
        set((s) => {
          const account = accountId === null ? undefined : (accountId ?? firstAccountId(s));
          const next = contributeToGoal(s, id, amount, { date: today(), accountId: account, txId: newId() });
          return {
            goals: next.goals,
            transactions: next.transactions,
            progress: progressFor(s, amount > 0 ? XP.goalContribution : 0),
          };
        }),

      applyImport: (preview, accepted) =>
        set((s) => {
          const next = reconcileRecurrences(applyImportCore(s, preview, accepted, newId)).state;
          return { ...next, progress: progressFor(s, XP.import) };
        }),

      completeMission: (id, xp, title) =>
        set((s) => {
          const key = missionKey(id, today());
          if (s.progress.completedMissions.includes(key)) return {};
          return {
            progress: { ...progressFor(s, xp), completedMissions: [...s.progress.completedMissions, key] },
            celebrations: [...s.celebrations, { title: 'Missão cumprida', body: title, xp }],
          };
        }),

      startChallenge: (id) =>
        set((s) => {
          const runs = s.progress.challenges ?? [];
          if (runs.some((r) => r.id === id && !r.finishedAt)) return {};
          return { progress: { ...s.progress, challenges: [...runs, { id, startedAt: today() }] } };
        }),
      stopChallenge: (id) =>
        set((s) => ({ progress: { ...s.progress, challenges: (s.progress.challenges ?? []).filter((r) => r.id !== id || !!r.finishedAt) } })),

      checkAchievements: () => {
        const s0 = get();
        // Desafios que terminaram viram broche (ou só fecham, sem medalha e sem bronca).
        const done = challengesToFinish(s0, s0.progress.challenges ?? [], today());
        if (done.length) {
          const xp = done.reduce((a, d) => a + (d.medal ? MEDAL_XP[d.medal] : 0), 0);
          set({
            progress: {
              ...s0.progress,
              xp: s0.progress.xp + xp,
              challenges: (s0.progress.challenges ?? []).map((r) => {
                const d = done.find((x) => x.run === r);
                return d ? { ...r, finishedAt: today(), medal: d.medal } : r;
              }),
            },
            celebrations: [
              ...s0.celebrations,
              ...done.map((d) =>
                d.medal
                  ? { title: `Broche de ${d.medal}: ${d.def.title}`, body: `${d.score} ${d.def.unit}. Está no seu perfil.`, xp: MEDAL_XP[d.medal] }
                  : { title: `${d.def.title} terminou`, body: `${d.score} ${d.def.unit}. Quer tentar de novo? Cada tentativa conta.`, xp: 0 },
              ),
            ],
          });
        }
        const s = get();
        const fresh = newAchievements(s, today());
        if (!fresh.length) return;
        set({
          progress: {
            ...s.progress,
            xp: s.progress.xp + fresh.length * XP.achievement,
            achievements: [...s.progress.achievements, ...fresh.map((a) => ({ id: a.id, unlockedAt: today() }))],
          },
          celebrations: [
            ...s.celebrations,
            fresh.length === 1
              ? { title: `Conquista: ${fresh[0].title}`, body: fresh[0].description, xp: XP.achievement }
              : { title: `${fresh.length} conquistas desbloqueadas`, body: fresh.map((a) => a.title).join(', '), xp: fresh.length * XP.achievement },
          ],
        });
      },
    }),
    {
      name: 'monecont-v1',
      // v2: arruma fixas cadastradas à mão que duplicavam com o extrato importado.
      // v3: troca as cores roxas das categorias padrão pela paleta nova.
      // v4: tira do histórico das metas aportes que foram desfeitos à mão no "Já guardado".
      version: 4,
      migrate: (persisted, version) => {
        let data = persisted as FinanceState;
        if (version < 2 && data?.recurrences && data?.transactions) data = reconcileRecurrences(data).state;
        if (version < 3 && data?.categories) data = refreshCategoryColors(data);
        if (version < 4 && data?.goals && data?.transactions) data = repairGoalHistory(data);
        return data;
      },
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (s) => {
        // Só os dados; ações e estado de interface ficam fora.
        const { hydrated, celebrations, ...rest } = s;
        void hydrated;
        void celebrations;
        return Object.fromEntries(Object.entries(rest).filter(([, v]) => typeof v !== 'function')) as unknown as FinanceState;
      },
      onRehydrateStorage: () => () => {
        useFinance.setState({ hydrated: true });
      },
    },
  ),
);

/** Lê só os dados (sem as ações), para passar às funções do núcleo. */
export function snapshot(s: FinanceStore): FinanceState {
  return s;
}
