import { listPayments } from './agenda';
import { committedLimit, planLastMonth } from './cards';
import { monthOf } from './dates';
import type { FinanceState, ISODate } from './types';

/**
 * Como subir o score de crédito (Serasa, Boa Vista, SPC).
 *
 * O score é calculado pelos birôs e ninguém garante número. Aqui o app olha os próprios dados
 * da pessoa (contas atrasadas, uso do limite, parcelas) e completa com o que vale para todo mundo.
 */

export type ScoreTipStatus = 'atencao' | 'ok' | 'dica';

export interface ScoreTip {
  id: string;
  title: string;
  body: string;
  icon: string;
  status: ScoreTipStatus;
  /** Menor = mais importante. */
  priority: number;
  route?: string;
}

/** Uso do limite acima disso pesa contra no score. */
export const HEALTHY_LIMIT_USE = 0.3;

export function creditScoreTips(state: FinanceState, todayISO: ISODate): ScoreTip[] {
  const tips: ScoreTip[] = [];

  // 1. Contas em dia: o que mais pesa.
  const overdue = listPayments(state, todayISO).filter((p) => p.overdue && !p.paid);
  if (overdue.length) {
    tips.push({
      id: 'atrasadas',
      status: 'atencao',
      priority: 1,
      icon: 'alert-circle',
      title: overdue.length === 1 ? '1 conta atrasada' : `${overdue.length} contas atrasadas`,
      body: 'Pagar em dia é o que mais pesa no score. Comece pela mais antiga e, se não der para quitar, negocie antes que vire dívida negativada.',
      route: '/contas',
    });
  } else {
    tips.push({
      id: 'atrasadas',
      status: 'ok',
      priority: 6,
      icon: 'checkmark-circle',
      title: 'Contas em dia',
      body: 'Continue assim: pagamento em dia, mês após mês, é o que mais sobe o score. Os lembretes do app ajudam.',
    });
  }

  // 2. Uso do limite do cartão.
  const uses = state.cards
    .filter((c) => c.limit > 0)
    .map((c) => ({ card: c, use: committedLimit(state, c, todayISO).used / c.limit }));
  if (uses.length) {
    const worst = uses.reduce((a, b) => (b.use > a.use ? b : a));
    const pct = Math.round(worst.use * 100);
    if (worst.use > 0.5) {
      tips.push({
        id: 'limite',
        status: 'atencao',
        priority: 2,
        icon: 'card',
        title: `${pct}% do limite do ${worst.card.name} comprometido`,
        body: 'Usar mais da metade do limite passa a imagem de aperto. Tente ficar abaixo de 30%: adiante parte da fatura ou segure compras parceladas.',
        route: '/cartoes',
      });
    } else if (worst.use > HEALTHY_LIMIT_USE) {
      tips.push({
        id: 'limite',
        status: 'dica',
        priority: 3,
        icon: 'card',
        title: `${pct}% do limite em uso`,
        body: 'Abaixo de 30% do limite é o ponto ideal para o score. Você está perto.',
        route: '/cartoes',
      });
    } else {
      tips.push({
        id: 'limite',
        status: 'ok',
        priority: 7,
        icon: 'card',
        title: 'Uso do limite saudável',
        body: `Você usa até ${pct}% do limite. Abaixo de 30% conta a seu favor.`,
      });
    }
  }

  // 3. Muitas parcelas abertas.
  const month = monthOf(todayISO);
  const active = state.plans.filter((p) => planLastMonth(p) >= month).length;
  if (active >= 5) {
    tips.push({
      id: 'parcelas',
      status: 'dica',
      priority: 4,
      icon: 'layers',
      title: `${active} compras parceladas em aberto`,
      body: 'Muitas parcelas ao mesmo tempo reduzem sua margem. Antes de parcelar de novo, veja no Futuro quando as atuais acabam.',
      route: '/futuro',
    });
  }

  // 4. Dívidas, para quem está saindo delas.
  if (state.profile.objective === 'sair_dividas' || state.goals.some((g) => g.kind === 'divida')) {
    tips.push({
      id: 'negociar',
      status: 'dica',
      priority: 3,
      icon: 'chatbubbles',
      title: 'Nome limpo primeiro',
      body: 'Dívida negativada derruba o score. Negociar nos canais oficiais (Serasa Limpa Nome, feirões do Banco Central e do Procon) e pagar o acordo em dia faz o score voltar a subir.',
    });
  }

  // 5. O que vale para todo mundo.
  tips.push(
    {
      id: 'cadastro-positivo',
      status: 'dica',
      priority: 5,
      icon: 'document-text',
      title: 'Cadastro Positivo ativo',
      body: 'Ele mostra as contas que você paga em dia (luz, celular, parcelas). Vem ligado por padrão; confira no app da Serasa ou da Boa Vista se não foi desligado.',
    },
    {
      id: 'dados',
      status: 'dica',
      priority: 8,
      icon: 'person-circle',
      title: 'Dados atualizados',
      body: 'Endereço, telefone e renda atualizados nos birôs e no seu banco ajudam a análise de crédito.',
    },
    {
      id: 'consultas',
      status: 'dica',
      priority: 9,
      icon: 'search',
      title: 'Um pedido de crédito por vez',
      body: 'Pedir cartão ou empréstimo em vários lugares na mesma semana gera muitas consultas e pode baixar o score por um tempo.',
    },
  );

  return tips.sort((a, b) => a.priority - b.priority);
}
