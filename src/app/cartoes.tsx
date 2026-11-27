import { router } from 'expo-router';
import { View } from 'react-native';

import {
  addMonths,
  bestPurchaseDay,
  committedLimit,
  formatBRL,
  invoiceFor,
  monthYearLabel,
  planInstallmentForMonth,
  planLastMonth,
  type Card as CardT,
  type FinanceState,
} from '@/core';
import { useToday } from '@/store/derived';
import { useFinance } from '@/store/useFinance';
import { Button, Card, Empty, ListRow, Money, Pill, Row, Screen, SectionHeader, Spread, T } from '@/ui/components';
import { C, S } from '@/ui/theme';

export default function Cartoes() {
  const s = useFinance();
  const todayISO = useToday();

  return (
    <Screen title="Cartões" back right={<Pill tone="blue">{`${s.cards.length} ${s.cards.length === 1 ? 'cartão' : 'cartões'}`}</Pill>}>
      {s.cards.length === 0 ? (
        <Empty icon="card" title="Nenhum cartão" body="Cadastre seu cartão para ver faturas futuras, parcelas e o melhor dia de compra." action="Adicionar cartão" onAction={() => router.push('/cartao-form')} />
      ) : (
        s.cards.map((c) => <CardBlock key={c.id} card={c} todayISO={todayISO} />)
      )}
      {s.cards.length > 0 && <Button label="Adicionar cartão" icon="add" variant="ghost" onPress={() => router.push('/cartao-form')} />}
    </Screen>
  );
}

function CardBlock({ card, todayISO }: { card: CardT; todayISO: string }) {
  const s = useFinance();
  const state = s as FinanceState;
  const lim = committedLimit(state, card, todayISO);
  const inv = invoiceFor(state, card, lim.accumulatingMonth);
  const plans = s.plans.filter((p) => p.cardId === card.id && planLastMonth(p) >= lim.accumulatingMonth);
  const next = [1, 2, 3].map((i) => invoiceFor(state, card, addMonths(lim.accumulatingMonth, i)));
  const openShare = card.limit ? lim.openInvoices / card.limit : 0;
  const futureShare = card.limit ? lim.futureInstallments / card.limit : 0;

  return (
    <View style={{ gap: S.md }}>
      <Card style={{ backgroundColor: card.color + '55' }} onPress={() => router.push({ pathname: '/cartao-form', params: { id: card.id } })}>
        <Spread>
          <T variant="h3">{card.name}</T>
          <T variant="small" color={C.text}>fecha {card.closingDay} · vence {card.dueDay}</T>
        </Spread>
        <T variant="small" color={C.text}>Fatura de {monthYearLabel(lim.accumulatingMonth)} (acumulando)</T>
        <Money value={Math.abs(inv.total)} big />
        <T variant="small" color={C.text}>
          {formatBRL(Math.abs(inv.purchases))} em compras + {formatBRL(Math.abs(inv.installments))} em parcelas
        </T>
      </Card>

      <Card>
        <T variant="muted">Limite comprometido</T>
        <Spread>
          <T variant="money" style={{ fontSize: 17, fontWeight: '700' }}>{formatBRL(lim.used)}</T>
          <T variant="small">de {formatBRL(card.limit)} · {Math.round(lim.ratio * 100)}%</T>
        </Spread>
        <View style={{ height: 8, borderRadius: 99, backgroundColor: C.track, flexDirection: 'row', overflow: 'hidden' }}>
          <View style={{ width: `${Math.min(100, openShare * 100)}%`, backgroundColor: C.blue }} />
          <View style={{ width: `${Math.min(100 - openShare * 100, futureShare * 100)}%`, backgroundColor: C.gold }} />
        </View>
        <Spread>
          <Row gap={4}>
            <View style={{ width: 8, height: 8, borderRadius: 2, backgroundColor: C.blue }} />
            <T variant="small">faturas abertas</T>
          </Row>
          <Row gap={4}>
            <View style={{ width: 8, height: 8, borderRadius: 2, backgroundColor: C.gold }} />
            <T variant="small">parcelas futuras</T>
          </Row>
        </Spread>
        <T variant="small">Disponível: {formatBRL(lim.available)} · Melhor dia de compra: <T variant="small" color={C.gold}>{bestPurchaseDay(card)}</T></T>
      </Card>

      <SectionHeader title="Próximas faturas" />
      <Card>
        {next.map((n, i) => (
          <ListRow key={n.month} last={i === next.length - 1} title={monthYearLabel(n.month)} subtitle={n.installments ? `${formatBRL(Math.abs(n.installments))} já em parcelas` : 'sem parcelas'} right={<Money value={Math.abs(n.total)} />} />
        ))}
        <T variant="small">Valores futuros contam só o que já está parcelado. Compras novas entram conforme você lança.</T>
      </Card>

      <SectionHeader title="Parcelamentos ativos" />
      <Card>
        {plans.length === 0 ? (
          <T variant="muted">Nenhum parcelamento em andamento.</T>
        ) : (
          plans.map((p, i) => {
            const inst = planInstallmentForMonth(p, lim.accumulatingMonth);
            return (
              <ListRow
                key={p.id}
                last={i === plans.length - 1}
                title={
                  <Row>
                    <T variant="bodyStrong" numberOfLines={1} style={{ flexShrink: 1 }}>{p.description}</T>
                    <Pill tone="blue">{inst ? `${inst.number}/${p.total}` : `0/${p.total}`}</Pill>
                  </Row>
                }
                subtitle={`termina em ${monthYearLabel(planLastMonth(p))}`}
                right={<Money value={Math.abs(p.installmentAmount)} />}
              />
            );
          })
        )}
      </Card>
      <Button label="Simular compra neste cartão" icon="calculator" variant="ghost" onPress={() => router.push({ pathname: '/simulador', params: { cardId: card.id } })} />
    </View>
  );
}
