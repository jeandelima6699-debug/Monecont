import {
  averageVariable,
  expectedIncome,
  fixedExpenses,
  historyMonths,
  projectTimeline,
  spendByCategory,
  upcomingReliefs,
} from './budget';
import { committedLimit } from './cards';
import { categoryById } from './categories';
import { dayOf, daysInMonth, monthDiff, monthLabel, monthOf } from './dates';
import { emergencyTarget, monthlyCostOfLiving, reserveMonths } from './goals';
import { formatBRL } from './money';
import { priceIncrease } from './recurrence';
import type { Cents, FinanceState, ID, ISODate, MonthKey, Objective } from './types';

export type InsightSeverity = 'alta' | 'media' | 'baixa' | 'positiva';

export interface Insight {
  id: string;
  severity: InsightSeverity;
  title: string;
  body: string;
  /** Rótulo curto, ex.: categoria ou mês. */
  tag?: string;
  action?: { label: string; route: string };
}

const SEVERITY_ORDER: Record<InsightSeverity, number> = { alta: 0, media: 1, baixa: 2, positiva: 3 };
const pctText = (v: number) => `${Math.round(v * 100)}%`;

/**
 * O consultor: lê os dados e devolve conselhos concretos, com números da própria pessoa,
 * priorizados pelo objetivo dela. Tudo determinístico e explicável.
 */
export function generateInsights(state: FinanceState, todayISO: ISODate): Insight[] {
  const month = monthOf(todayISO);
  const out: Insight[] = [];
  const income = expectedIncome(state, month);
  const objective = state.profile.objective;

  // 1. Mês negativo pela frente
  const timeline = projectTimeline(state, month, { months: 6 });
  const negative = timeline.find((m) => m.balance < 0);
  if (negative && negative.month === month) {
    const st = timeline[0];
    out.push({
      id: `negativo-${month}`,
      severity: 'alta',
      tag: 'Este mês',
      title: 'Este mês está passando do limite',
      body: `O variável já chegou a ${formatBRL(st.variable)} e a previsão é fechar em ${formatBRL(st.balance)}. Segure gastos com delivery, compras e lazer até o fim do mês e evite usar cheque especial ou parcelar.`,
      action: { label: 'Ver para onde foi', route: '/extrato' },
    });
  } else if (negative) {
    const monthsBefore = Math.max(1, monthDiff(month, negative.month));
    const perMonth = Math.ceil(Math.abs(negative.balance) / monthsBefore / 100) * 100;
    const drivers = [
      negative.installments ? `parcelas de ${formatBRL(negative.installments)}` : '',
      negative.bills ? `contas avulsas de ${formatBRL(negative.bills)}` : '',
    ].filter(Boolean);
    out.push({
      id: `negativo-${negative.month}`,
      severity: 'alta',
      tag: monthLabel(negative.month, true),
      title: `${capitalize(monthLabel(negative.month, true))} fecha no vermelho`,
      body:
        `Previsão de ${formatBRL(negative.balance)} em ${monthLabel(negative.month, true)}` +
        (drivers.length ? `, puxado por ${drivers.join(' e ')}` : '') +
        `. Guardar ${formatBRL(perMonth)} por mês até lá resolve.`,
      action: { label: 'Ver linha do tempo', route: '/futuro' },
    });
  }

  // 2. Categoria acima do próprio histórico (ritmo do mês)
  const hist = historyMonths(state, month);
  if (hist.length) {
    const progress = dayOf(todayISO) / daysInMonth(month);
    const avgBy = new Map<ID, Cents>();
    for (const m of hist) for (const c of spendByCategory(state, m)) avgBy.set(c.category.id, (avgBy.get(c.category.id) ?? 0) + c.amount / hist.length);
    for (const c of spendByCategory(state, month)) {
      if (c.category.group === 'essencial' && c.category.id !== 'mercado') continue;
      const avg = avgBy.get(c.category.id) ?? 0;
      const expectedSoFar = avg * Math.max(progress, 0.25);
      if (avg > 0 && c.amount > expectedSoFar * 1.25 && c.amount - expectedSoFar > 10000) {
        const over = c.amount / avg - 1;
        out.push({
          id: `ritmo-${c.category.id}`,
          severity: over > 0.3 ? 'media' : 'baixa',
          tag: c.category.name,
          title: `${c.category.name} acima do seu normal`,
          body:
            over > 0
              ? `Já foram ${formatBRL(c.amount)} este mês, ${pctText(over)} acima da sua média mensal de ${formatBRL(Math.round(avg))}.`
              : `Já foram ${formatBRL(c.amount)}, mais rápido que o seu ritmo normal para esta altura do mês.`,
          action: { label: 'Ver gastos', route: '/extrato' },
        });
      }
    }
  }

  // 3. Peso das categorias na renda
  if (income > 0) {
    const base = hist[0] ?? month;
    for (const c of spendByCategory(state, base)) {
      const ref = c.category.reference;
      if (!ref) continue;
      const share = c.amount / income;
      if (share > ref * 1.2 && c.amount > 10000) {
        out.push({
          id: `peso-${c.category.id}`,
          severity: share > ref * 1.6 ? 'media' : 'baixa',
          tag: c.category.name,
          title: `${c.category.name} pesa ${pctText(share)} da renda`,
          body: `A referência saudável é até ${pctText(ref)}. Trazer para esse nível libera ${formatBRL(Math.round(c.amount - income * ref))} por mês.`,
        });
      }
    }
  }

  // 4. Custo fixo alto
  const fixed = fixedExpenses(state);
  if (income > 0 && fixed / income > 0.6) {
    out.push({
      id: 'fixo-alto',
      severity: 'media',
      title: `Custo fixo consome ${pctText(fixed / income)} da renda`,
      body: 'Acima de 60% sobra pouco espaço para imprevistos. Comece revisando planos de celular, internet e assinaturas.',
      action: { label: 'Ver despesas fixas', route: '/fixas' },
    });
  }

  // 5. Assinaturas
  const subs = state.recurrences.filter((r) => r.active && r.categoryId === 'assinaturas');
  if (subs.length >= 3) {
    const total = Math.abs(subs.reduce((a, r) => a + r.amount, 0));
    out.push({
      id: 'assinaturas',
      severity: 'baixa',
      tag: 'Assinaturas',
      title: `${subs.length} assinaturas somam ${formatBRL(total)}/mês`,
      body: `São ${formatBRL(total * 12)} por ano. Cancelar a que você menos usa é dinheiro de volta todo mês.`,
      action: { label: 'Revisar assinaturas', route: '/fixas?filtro=assinaturas' },
    });
  }

  // 6. Reajustes
  for (const r of state.recurrences) {
    const inc = priceIncrease(r, state.transactions);
    if (inc && inc.pct >= 0.05) {
      out.push({
        id: `reajuste-${r.id}`,
        severity: 'baixa',
        tag: r.name,
        title: `${r.name} subiu ${pctText(inc.pct)}`,
        body: `Passou de ${formatBRL(inc.from)} para ${formatBRL(inc.to)}. Vale negociar ou comparar outras opções.`,
      });
    }
  }

  // 7. Cartão muito comprometido
  for (const card of state.cards) {
    const c = committedLimit(state, card, todayISO);
    if (c.ratio > 0.7) {
      out.push({
        id: `cartao-${card.id}`,
        severity: c.ratio > 0.9 ? 'alta' : 'media',
        tag: card.name,
        title: `${pctText(c.ratio)} do limite do ${card.name} comprometido`,
        body: `Faturas abertas e parcelas futuras somam ${formatBRL(c.used)}. Evite novos parcelamentos até baixar de 50%.`,
        action: { label: 'Ver cartão', route: '/cartoes' },
      });
    }
  }

  // 8. Folgas chegando: direcionar para o objetivo
  const relief = upcomingReliefs(state, month, 4)[0];
  if (relief) {
    out.push({
      id: `folga-${relief.plan.id}`,
      severity: 'positiva',
      tag: monthLabel(relief.freeFrom, true),
      title: `Em ${monthLabel(relief.freeFrom, true)} você ganha ${formatBRL(relief.amount)}/mês de folga`,
      body: `O parcelamento "${relief.plan.description}" termina. ${objectiveNudge(objective, relief.amount)}`,
    });
  }

  // 9. Reserva de emergência
  const rm = reserveMonths(state, month);
  if (!state.goals.some((g) => g.kind === 'reserva') && objective !== 'sair_dividas') {
    const target = emergencyTarget(state, month);
    out.push({
      id: 'criar-reserva',
      severity: 'media',
      title: 'Monte sua reserva de emergência',
      body:
        target > 0
          ? `Pelo seu custo de vida, o ideal é ${formatBRL(target)} (6 meses). Comece com qualquer valor: o hábito vale mais que a quantia.`
          : 'O ideal é ter 6 meses do seu custo de vida guardados. Assim que o app conhecer seus gastos, ele calcula o valor. Comece com qualquer quantia: o hábito vale mais.',
      action: { label: 'Criar reserva', route: '/metas' },
    });
  } else if (rm >= 1 && rm < 6) {
    out.push({
      id: 'reserva-progresso',
      severity: 'positiva',
      title: `Sua reserva já cobre ${rm.toFixed(1).replace('.', ',')} meses`,
      body: 'Cada mês de reserva é um mês de tranquilidade se algo der errado. Continue no ritmo.',
    });
  }

  // 10. Mês atual positivo
  const cur = timeline[0];
  if (cur && cur.balance > 0 && income > 0 && !negative) {
    out.push({
      id: 'mes-azul',
      severity: 'positiva',
      title: `Previsão de fechar ${monthLabel(month, true)} com ${formatBRL(cur.balance)} sobrando`,
      body: objectiveNudge(objective, cur.balance),
    });
  }

  return out.sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity]);
}

function objectiveNudge(objective: Objective, amount: Cents): string {
  switch (objective) {
    case 'sair_dividas':
      return `Direcione ${formatBRL(amount)} para a dívida de juros mais alto e saia dela mais rápido.`;
    case 'reserva':
      return `Mande ${formatBRL(amount)} para a reserva e encurte o caminho até a meta.`;
    case 'investir':
      return `Programe esse valor como aporte automático no dia do salário.`;
    case 'comprar':
      return `Coloque esse valor na meta de compra e compre à vista, sem juros.`;
    default:
      return `Decida agora o destino desse dinheiro antes que ele se perca no dia a dia.`;
  }
}

function capitalize(s: string) {
  return s[0].toUpperCase() + s.slice(1);
}

// ------------------------------------------------------------ Plano de distribuição

export interface DistributionItem {
  id: 'essenciais' | 'estilo' | 'objetivo' | 'futuro';
  label: string;
  share: number;
  amount: Cents;
  color: string;
}

const BASE: Record<Objective, [number, number, number, number]> = {
  sair_dividas: [0.55, 0.1, 0.3, 0.05],
  reserva: [0.55, 0.15, 0.2, 0.1],
  comprar: [0.55, 0.15, 0.2, 0.1],
  investir: [0.5, 0.15, 0.15, 0.2],
  controle: [0.5, 0.3, 0.1, 0.1],
};

const OBJECTIVE_LABEL: Record<Objective, string> = {
  sair_dividas: 'Quitar dívidas',
  reserva: 'Reserva de emergência',
  comprar: 'Meta de compra',
  investir: 'Reserva',
  controle: 'Reserva',
};

/**
 * Como dividir a renda do mês. Parte de uma base pelo objetivo e ajusta os essenciais
 * ao que a pessoa realmente gasta (arredondado para cima de 5 em 5%), tirando primeiro do estilo de vida.
 */
export function distributionPlan(state: FinanceState, current: MonthKey): DistributionItem[] {
  const income = expectedIncome(state, current);
  const objective = state.profile.objective;
  let [ess, est, obj, fut] = BASE[objective];

  const essentialsActual = essentialSpending(state, current);
  if (income > 0 && essentialsActual > 0) {
    const real = Math.min(0.75, Math.ceil((essentialsActual / income) * 20) / 20);
    if (real > ess) {
      let extra = real - ess;
      ess = real;
      const takeEst = Math.min(extra, Math.max(0, est - 0.05));
      est -= takeEst;
      extra -= takeEst;
      if (extra > 0) {
        const pool = obj + fut;
        obj -= (extra * obj) / pool;
        fut -= (extra * fut) / pool;
      }
    }
  }
  const items: Omit<DistributionItem, 'amount'>[] = [
    { id: 'essenciais', label: 'Essenciais', share: ess, color: '#6CA8FF' },
    { id: 'estilo', label: 'Estilo de vida', share: est, color: '#FF8FA3' },
    { id: 'objetivo', label: OBJECTIVE_LABEL[objective], share: obj, color: '#F2B544' },
    { id: 'futuro', label: 'Investir', share: fut, color: '#4FD1A5' },
  ];
  const amounts = items.map((i) => Math.round((income * i.share) / 100) * 100);
  // Ajuste de arredondamento no item "essenciais" para fechar a renda.
  amounts[0] += income - amounts.reduce((a, b) => a + b, 0);
  return items.map((i, k) => ({ ...i, amount: amounts[k] }));
}

/** Gasto essencial médio: fixas essenciais + variável essencial. */
export function essentialSpending(state: FinanceState, current: MonthKey): Cents {
  const months = historyMonths(state, current);
  const list = months.length ? months : [current];
  let total = 0;
  for (const m of list) {
    for (const c of spendByCategory(state, m)) if (c.category.group === 'essencial') total += c.amount;
  }
  const avg = total / list.length;
  const fixedEssential = Math.abs(
    state.recurrences
      .filter((r) => r.active && r.kind === 'despesa' && categoryById(state.categories, r.categoryId).group === 'essencial')
      .reduce((a, r) => a + r.amount, 0),
  );
  return Math.max(Math.round(avg), fixedEssential);
}

// ------------------------------------------------------------ Resumo do consultor

export function advisorSummary(state: FinanceState, todayISO: ISODate) {
  const month = monthOf(todayISO);
  return {
    income: expectedIncome(state, month),
    fixed: fixedExpenses(state),
    variableAvg: averageVariable(state, month),
    costOfLiving: monthlyCostOfLiving(state, month),
    reserveMonths: reserveMonths(state, month),
    historyMonths: historyMonths(state, month, 12).length,
  };
}
