import { Ionicons } from '@expo/vector-icons';
import { router, type Href } from 'expo-router';
import { Pressable, useWindowDimensions, View } from 'react-native';

import {
  bankById,
  committedLimit,
  dateInMonth,
  formatBRL,
  formatDateBR,
  guessBank,
  habitJourney,
  invoiceFor,
  JOURNEY_DAYS,
  moneyOverview,
  monthLabel,
  startingPoint,
  weeklyMissions,
  type FinanceState,
} from '@/core';
import { useOverview } from '@/store/derived';
import { useFinance } from '@/store/useFinance';
import { BankBadge } from '@/ui/bank';
import { ScoreRing } from '@/ui/charts';
import { Bar, Button, Card, HeroCard, ListRow, Money, Pill, Row, Screen, SectionHeader, Spread, T } from '@/ui/components';
import { SpendingDonut } from '@/ui/spending';
import { C, S, WIDE_BREAKPOINT } from '@/ui/theme';

const WEEKDAYS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];

export default function Home() {
  const s = useFinance();
  const o = useOverview();
  const state = s as FinanceState;
  const d = new Date();
  const greeting = `${WEEKDAYS[d.getDay()]}, ${d.getDate()} de ${monthLabel(o.month, true)}`;
  const insight = o.insights[0];
  const next = o.payments.filter((p) => !p.paid).slice(0, 3);
  const missions = weeklyMissions(s, o.todayISO);
  const mission = missions.find((m) => !m.done) ?? missions[0];
  const review = s.transactions.filter((t) => t.needsReview).length;
  const st = o.status;
  const start = startingPoint(state, o.todayISO);
  const journey = habitJourney(state, o.todayISO);
  const money = moneyOverview(state);
  const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
  const heroLabel = !start.active
    ? `Livre para gastar em ${monthLabel(o.month, true)}`
    : start.untilIncome
      ? `Livre até o salário (${formatDateBR(start.endDate).slice(0, 5)})`
      : `Livre até dia ${Number(start.endDate.slice(8))}`;
  const cardRows = s.cards.map((card) => {
    const lim = committedLimit(state, card, o.todayISO);
    const inv = invoiceFor(state, card, lim.accumulatingMonth);
    return { card, total: Math.abs(inv.total), due: dateInMonth(lim.accumulatingMonth, card.dueDay), ratio: lim.ratio };
  });

  // Número principal: no primeiro mês, parte do saldo de hoje; depois, o orçamento do mês.
  const free = start.active ? start.free : st.freeToSpend;
  const daysLeft = start.active ? start.daysLeft : st.daysLeft + 1;
  const perDay = start.active ? start.perDay : free > 0 ? Math.floor(free / Math.max(1, daysLeft)) : 0;
  const todayRatio = perDay > 0 ? start.spentToday / perDay : start.spentToday > 0 ? 1 : 0;
  // No computador a tela é larga: duas colunas em vez de uma fila comprida.
  const wide = useWindowDimensions().width >= WIDE_BREAKPOINT;

  const main = (
    <>
      <HeroCard>
        <Spread>
          <T variant="small" color={C.text}>{heroLabel}</T>
          {start.active ? <Pill tone="blue" icon="flag">ponto de partida</Pill> : null}
        </Spread>
        <Money value={free} big color={free < 0 ? C.coral : C.gold} style={{ fontSize: 38 }} />
        {free > 0 ? (
          <T variant="bodyStrong">
            ≈ {formatBRL(perDay)} por dia <T variant="muted">{daysLeft === 1 ? 'hoje' : `nos próximos ${daysLeft} dias`}</T>
          </T>
        ) : (
          <T variant="bodyStrong" color={C.coral}>{start.untilIncome ? 'O que vence até o salário' : 'O que vence até o fim do mês'} passa do que você tem. Veja as contas abaixo.</T>
        )}
        {perDay > 0 && (
          <View style={{ gap: 6, marginTop: S.xs }}>
            <Bar value={todayRatio} color={todayRatio > 1 ? C.coral : todayRatio > 0.8 ? C.amber : C.mint} height={10} />
            <Spread>
              <T variant="small" color={C.text} numberOfLines={1} style={{ flexShrink: 1 }}>
                Hoje: {formatBRL(start.spentToday)} de {formatBRL(perDay)}
              </T>
              <T variant="small" numberOfLines={1}>{todayRatio > 1 ? 'passou, sem drama' : todayRatio > 0 ? 'no ritmo' : 'nada gasto ainda'}</T>
            </Spread>
          </View>
        )}
        <T variant="small" color={C.muted}>
          {start.active
            ? `Nas contas agora: ${formatBRL(start.balanceNow)}${start.incomeAhead ? ` + ${formatBRL(start.incomeAhead)} a receber` : ''}${start.billsAhead ? ` − ${formatBRL(start.billsAhead)} a vencer` : ''}${start.goalsAhead ? ` − ${formatBRL(start.goalsAhead)} das metas` : ''}.`
            : `Renda ${formatBRL(st.income)} − ${formatBRL(st.committed)} já comprometidos − ${formatBRL(st.variableSpent)} gastos.`}
        </T>
      </HeroCard>

      {!journey.done && (
        <Card>
          <Spread>
            <View style={{ flex: 1 }}>
              <T variant="small">Sua base</T>
              <T variant="h3">{`Dia ${journey.day} de ${JOURNEY_DAYS} · ${plural(journey.loggedDays, 'dia registrado', 'dias registrados')}`}</T>
            </View>
            <Ionicons name="leaf" size={22} color={C.mint} />
          </Spread>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginVertical: S.xs }}>
            {Array.from({ length: JOURNEY_DAYS }, (_, i) => {
              const c = journey.calendar[i];
              const isToday = i === journey.day - 1;
              return (
                <View
                  key={i}
                  style={{
                    width: 18,
                    height: 18,
                    borderRadius: 6,
                    backgroundColor: c?.logged ? C.gold : c ? C.surface2 : 'transparent',
                    borderWidth: 1.5,
                    borderColor: isToday ? C.gold : c ? C.lineStrong : C.line,
                  }}
                />
              );
            })}
          </View>
          {journey.next ? (
            <T variant="small">
              {`${journey.next.days - journey.loggedDays === 1 ? 'Falta' : 'Faltam'} ${plural(journey.next.days - journey.loggedDays, 'dia', 'dias')} com registro para destravar ${journey.next.reward}.`}
            </T>
          ) : (
            <T variant="small" color={C.mint}>Base completa: o consultor já usa os seus números reais.</T>
          )}
          {journey.todayLogged ? (
            <Row>
              <Ionicons name="checkmark-circle" size={18} color={C.mint} />
              <T variant="small" color={C.mint}>Hoje já está registrado. Constância vale mais que perfeição.</T>
            </Row>
          ) : (
            <Button label="Registrar o dia de hoje" icon="add" onPress={() => router.push('/lancar')} />
          )}
        </Card>
      )}

      <SpendingDonut state={state} month={o.month} onEmpty={() => router.push('/lancar')} />
    </>
  );
  const lists = (
    <>
      <SectionHeader title={money.lines.length > 1 ? `Seu dinheiro em ${money.lines.length} contas` : 'Seu dinheiro'} action="+ conta" onAction={() => router.push('/conta-bancaria')} />
      <Card>
        <Money value={money.total} big color={money.total < 0 ? C.coral : C.text} />
        {money.lines.map((l, i) => (
          <ListRow
            key={l.account.id}
            last={i === money.lines.length - 1}
            leading={<BankBadge bank={l.bank} size={30} />}
            title={l.account.name}
            subtitle={l.bank && l.bank.name !== l.account.name ? l.bank.name : 'toque para corrigir o saldo'}
            right={<Money value={l.balance} color={l.balance < 0 ? C.coral : C.text} />}
            onPress={() => router.push({ pathname: '/conta-bancaria', params: { id: l.account.id } })}
          />
        ))}
      </Card>

      <SectionHeader title="Próximas contas" action="ver todas" onAction={() => router.push('/contas')} />
      <Card>
        {next.length === 0 ? (
          <ListRow last icon="repeat" iconColor={C.gold} title="Cadastre suas contas fixas" subtitle="Aluguel, internet, academia: o app lembra antes de vencer" onPress={() => router.push('/fixa-form')} />
        ) : (
          next.map((p, i) => (
            <ListRow
              key={p.key}
              last={i === next.length - 1}
              icon={p.kind === 'fatura' ? 'card' : p.kind === 'fixa' ? 'repeat' : 'receipt'}
              iconColor={p.overdue ? C.coral : p.kind === 'fatura' ? C.blue : C.gold}
              title={p.name}
              subtitle={p.overdue ? `Atrasada desde ${formatDateBR(p.dueDate)}` : `Vence ${formatDateBR(p.dueDate)}`}
              right={<Money value={p.amount} color={p.overdue ? C.coral : C.text} />}
              onPress={() => router.push('/contas')}
            />
          ))
        )}
      </Card>

      <SectionHeader title="Cartões" action={s.cards.length ? 'ver todos' : undefined} onAction={() => router.push('/cartoes')} />
      <Card>
        {cardRows.map((r) => (
          <ListRow
            key={r.card.id}
            leading={<BankBadge bank={bankById(r.card.bank) ?? guessBank(r.card.name)} size={30} fallback="card" />}
            title={r.card.name}
            subtitle={`Vence ${formatDateBR(r.due).slice(0, 5)}${r.card.limit ? ` · ${Math.round(r.ratio * 100)}% do limite` : ''}`}
            right={<Money value={r.total} />}
            onPress={() => router.push('/cartoes')}
          />
        ))}
        <ListRow
          last
          icon="add"
          iconColor={C.gold}
          title={s.cards.length ? 'Adicionar outro cartão' : 'Adicionar cartão de crédito'}
          subtitle={s.cards.length ? undefined : 'Faturas futuras, parcelas e o melhor dia de compra'}
          onPress={() => router.push('/cartao-form')}
        />
      </Card>

      {review > 0 && (
        <Card variant="inner" onPress={() => router.push('/revisar')}>
          <Spread>
            <Row>
              <Ionicons name="help-circle" size={18} color={C.gold} />
              <T variant="bodyStrong">{review} transação(ões) para revisar</T>
            </Row>
            <Ionicons name="chevron-forward" size={18} color={C.muted} />
          </Spread>
        </Card>
      )}
    </>
  );
  const extras = (
    <>
      {insight && (
        <Card variant="insight" onPress={() => router.push((insight.action?.route ?? '/consultor') as Href)}>
          <Spread>
            <Pill tone="gold" icon="sparkles">Consultor</Pill>
            <T variant="small">conselho do dia</T>
          </Spread>
          <T variant="bodyStrong">{insight.title}</T>
          <T variant="muted">{insight.body}</T>
        </Card>
      )}

      <Row gap={S.md} style={{ alignItems: 'stretch' }}>
        <Card onPress={() => router.push('/indice')} style={{ flex: 1, alignItems: 'center' }}>
          <ScoreRing score={o.score.total} size={72} />
          <T variant="small">Índice Monecont</T>
        </Card>
        {mission && (
          <Card onPress={() => router.push('/metas')} style={{ flex: 1.4, justifyContent: 'space-between' }}>
            <T variant="small" numberOfLines={1}>Missão da semana</T>
            <T variant="bodyStrong" numberOfLines={2}>{mission.title}</T>
            <Row>
              <Bar value={mission.current / mission.target} color={C.gold} style={{ flex: 1 }} />
              <Pill tone={mission.done ? 'mint' : 'gold'}>{mission.done ? 'feita' : `+${mission.xp} XP`}</Pill>
            </Row>
          </Card>
        )}
      </Row>

      <Row gap={S.sm} style={{ alignItems: 'stretch' }}>
        <Shortcut icon="list" label="Extrato" href="/extrato" />
        <Shortcut icon="repeat" label="Fixas" href="/fixas" />
        <Shortcut icon="card" label="Cartões" href="/cartoes" />
        <Shortcut icon="calculator" label="Posso comprar?" href="/simulador" />
      </Row>
    </>
  );

  return (
    <Screen wide={wide}>
      <Spread style={{ marginTop: S.sm }}>
        <View style={{ flex: 1 }}>
          <T variant="small">{greeting}</T>
          <T variant="title">{s.profile.name ? `Olá, ${s.profile.name}` : 'Olá'}</T>
        </View>
        <Row>
          <Pressable onPress={() => router.push('/perfil')} hitSlop={8} accessibilityLabel="Seu perfil">
            <Pill tone="gold" icon="flash">{`Nv ${o.level.level}`}</Pill>
          </Pressable>
          <Pressable onPress={() => router.push('/ajustes')} hitSlop={10} accessibilityLabel="Ajustes" style={{ padding: 6, borderRadius: 12, backgroundColor: C.surface }}>
            <Ionicons name="settings-outline" size={19} color={C.muted} />
          </Pressable>
        </Row>
      </Spread>

      {wide ? (
        <View style={{ flexDirection: 'row', gap: S.lg, alignItems: 'flex-start' }}>
          <View style={{ flex: 1.1, gap: S.md }}>{main}</View>
          <View style={{ flex: 1, gap: S.md }}>
            {lists}
            {extras}
          </View>
        </View>
      ) : (
        <>
          {main}
          {lists}
          {extras}
        </>
      )}
    </Screen>
  );
}

function Shortcut({ icon, label, href }: { icon: React.ComponentProps<typeof Ionicons>['name']; label: string; href: Href }) {
  return (
    <Card onPress={() => router.push(href)} style={{ flex: 1, flexBasis: 0, alignItems: 'center', justifyContent: 'flex-start', paddingVertical: S.md, paddingHorizontal: S.xs, gap: 6 }}>
      <Ionicons name={icon} size={20} color={C.gold} />
      <T variant="small" color={C.text} style={{ textAlign: 'center' }} numberOfLines={2}>
        {label}
      </T>
    </Card>
  );
}
