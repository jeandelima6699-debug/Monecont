import { router, type Href } from 'expo-router';
import { useMemo, useState } from 'react';
import { View } from 'react-native';

import {
  advisorSummary,
  creditScoreTips,
  distributionPlan,
  expectedIncome,
  formatBRL,
  historyMonths,
  monthLabel,
  spendByCategory,
  type FinanceState,
  type InsightSeverity,
  type Objective,
} from '@/core';
import { useOverview } from '@/store/derived';
import { useFinance } from '@/store/useFinance';
import { Bar, Button, Card, Chips, IconBadge, Money, Pill, Row, Screen, SectionHeader, Spread, StackBar, T, type IconName } from '@/ui/components';
import { C, S } from '@/ui/theme';

const OBJECTIVES: { value: Objective; label: string }[] = [
  { value: 'sair_dividas', label: 'Sair das dívidas' },
  { value: 'reserva', label: 'Reserva' },
  { value: 'comprar', label: 'Comprar algo' },
  { value: 'investir', label: 'Investir' },
  { value: 'controle', label: 'Controle' },
];

const SEV: Record<InsightSeverity, { tone: 'coral' | 'amber' | 'blue' | 'mint'; label: string }> = {
  alta: { tone: 'coral', label: 'prioridade' },
  media: { tone: 'amber', label: 'atenção' },
  baixa: { tone: 'blue', label: 'dica' },
  positiva: { tone: 'mint', label: 'bom sinal' },
};

export default function Consultor() {
  const s = useFinance();
  const o = useOverview();
  const state = s as FinanceState;
  const summary = useMemo(() => advisorSummary(state, o.todayISO), [state, o.todayISO]);
  const plan = useMemo(() => distributionPlan(state, o.month), [state, o.month]);
  const diag = useMemo(() => diagnosis(state, o.month), [state, o.month]);
  const scoreTips = useMemo(() => creditScoreTips(state, o.todayISO), [state, o.todayISO]);
  const [allTips, setAllTips] = useState(false);

  return (
    <Screen title="Consultor" subtitle={`${summary.historyMonths} ${summary.historyMonths === 1 ? 'mês' : 'meses'} de dados analisados`}>
      <T variant="label">Seu objetivo</T>
      <Chips options={OBJECTIVES} value={s.profile.objective} onChange={s.setObjective} wrap={false} />

      <Card>
        <Spread>
          <T variant="h3">Plano para {monthLabel(o.month, true)}</T>
          <T variant="small">renda {formatBRL(summary.income)}</T>
        </Spread>
        {summary.income > 0 ? (
          <>
            <StackBar parts={plan.map((p) => ({ value: p.share, color: p.color }))} />
            {plan.map((p) => (
              <Spread key={p.id} style={{ paddingVertical: 4 }}>
                <Row>
                  <View style={{ width: 10, height: 10, borderRadius: 3, backgroundColor: p.color }} />
                  <T>{p.label} · {Math.round(p.share * 100)}%</T>
                </Row>
                <Money value={p.amount} />
              </Spread>
            ))}
            <T variant="small">
              Base pelo seu objetivo, ajustada ao que você realmente gasta com o essencial. Separe a parte do objetivo no dia em que o salário cai.
            </T>
          </>
        ) : (
          <T variant="muted">Cadastre sua renda (salário como receita fixa) para montar o plano.</T>
        )}
      </Card>

      <SectionHeader title="O que eu faria agora" />
      {o.insights.length === 0 ? (
        <Card>
          <T variant="muted">Ainda tenho poucos dados. Lance seus gastos por alguns dias e eu começo a encontrar padrões.</T>
        </Card>
      ) : (
        o.insights.map((i) => (
          <Card key={i.id} variant={i.severity === 'alta' ? 'alert' : 'default'}>
            <Row>
              <Pill tone={SEV[i.severity].tone}>{SEV[i.severity].label}</Pill>
              {i.tag ? <T variant="small">{i.tag}</T> : null}
            </Row>
            <T variant="bodyStrong">{i.title}</T>
            <T variant="muted">{i.body}</T>
            {i.action ? (
              <Button label={i.action.label} variant="ghost" onPress={() => router.push(i.action!.route as Href)} style={{ alignSelf: 'flex-start', paddingVertical: 8 }} />
            ) : null}
          </Card>
        ))
      )}

      <SectionHeader title="Diagnóstico por área" />
      <Card>
        {diag.length === 0 ? (
          <T variant="muted">Sem gastos registrados ainda.</T>
        ) : (
          diag.map((d, i) => (
            <View key={d.id} style={{ gap: 6, paddingVertical: 8, borderBottomWidth: i === diag.length - 1 ? 0 : 1, borderBottomColor: C.line }}>
              <Spread>
                <Row style={{ flex: 1 }}>
                  <IconBadge icon={d.icon as IconName} color={d.color} size={28} />
                  <T variant="bodyStrong" numberOfLines={1} style={{ flex: 1 }}>{d.name}</T>
                </Row>
                <Money value={d.avg} />
              </Spread>
              {d.ref ? (
                <>
                  <Bar value={d.share / (d.ref * 1.6)} color={d.share > d.ref ? C.coral : C.mint} height={6} />
                  <T variant="small">
                    {Math.round(d.share * 100)}% da renda · referência até {Math.round(d.ref * 100)}%
                    {d.trend ? ` · ${d.trend}` : ''}
                  </T>
                </>
              ) : (
                <T variant="small">{Math.round(d.share * 100)}% da renda{d.trend ? ` · ${d.trend}` : ''}</T>
              )}
            </View>
          ))
        )}
      </Card>

      <SectionHeader title="Como subir seu score" action={allTips ? 'Ver menos' : `Ver todas (${scoreTips.length})`} onAction={() => setAllTips(!allTips)} />
      <Card style={{ gap: S.md }}>
        {(allTips ? scoreTips : scoreTips.slice(0, 3)).map((t) => {
          const color = t.status === 'atencao' ? C.coral : t.status === 'ok' ? C.mint : C.blue;
          return (
            <Row key={t.id} gap={S.md} style={{ alignItems: 'flex-start' }}>
              <IconBadge icon={t.icon as IconName} color={color} size={30} />
              <View style={{ flex: 1, gap: 2 }}>
                <T variant="bodyStrong">{t.title}</T>
                <T variant="small">{t.body}</T>
                {t.route ? (
                  <T variant="small" color={C.gold} onPress={() => router.push(t.route as Href)}>Ver agora →</T>
                ) : null}
              </View>
            </Row>
          );
        })}
        <T variant="small" color={C.faint}>O score é calculado pela Serasa, Boa Vista e SPC. Ninguém garante um número; esses hábitos são o que eles medem.</T>
      </Card>

      <SectionHeader title="Ferramentas" />
      <Card variant="inner" style={{ borderWidth: 1, borderColor: C.gold }}>
        <Row gap={S.md}>
          <IconBadge icon="trending-up" color={C.gold} />
          <View style={{ flex: 1 }}>
            <T variant="bodyStrong">Sua reserva rende o quanto podia?</T>
            <T variant="small">Compara onde ela está com o CDI e a poupança, com as taxas do Banco Central de hoje.</T>
          </View>
          <Pill tone="gold" icon="diamond">Pro</Pill>
        </Row>
        <Button label="Ver Reserva x CDI" onPress={() => router.push('/reserva-cdi')} />
      </Card>

      <Card variant="inner" style={{ borderWidth: 1, borderColor: C.gold }}>
        <Row gap={S.md}>
          <IconBadge icon="card" color={C.gold} />
          <View style={{ flex: 1 }}>
            <T variant="bodyStrong">Qual cartão combina com você?</T>
            <T variant="small">Compara cartões premium pelo seu gasto: milhas, sala VIP e anuidade. Mostra quanto cada um devolve por ano.</T>
          </View>
          <Pill tone="gold" icon="diamond">Pro</Pill>
        </Row>
        <Button label="Ver meu cartão ideal" onPress={() => router.push('/cartao-ideal')} />
      </Card>

      <Card variant="inner">
        <Row gap={S.md}>
          <IconBadge icon="calculator" color={C.blue} />
          <View style={{ flex: 1 }}>
            <T variant="bodyStrong">Posso comprar?</T>
            <T variant="small">Simule uma compra à vista ou parcelada e veja o efeito nos próximos meses.</T>
          </View>
        </Row>
        <Button label="Abrir simulador" variant="ghost" onPress={() => router.push('/simulador')} />
      </Card>
    </Screen>
  );
}

/** Média mensal por categoria (meses anteriores), peso na renda e tendência. */
function diagnosis(state: FinanceState, month: string) {
  const months = historyMonths(state, month);
  const base = months.length ? months : [month];
  const income = expectedIncome(state, month);
  const totals = new Map<string, { sum: number; first: number; last: number }>();
  base.forEach((m, idx) => {
    for (const c of spendByCategory(state, m)) {
      const t = totals.get(c.category.id) ?? { sum: 0, first: 0, last: 0 };
      t.sum += c.amount;
      if (idx === 0) t.last = c.amount; // mês mais recente
      if (idx === base.length - 1) t.first = c.amount;
      totals.set(c.category.id, t);
    }
  });
  return [...totals.entries()]
    .map(([id, t]) => {
      const cat = state.categories.find((c) => c.id === id)!;
      const avg = Math.round(t.sum / base.length);
      let trend = '';
      if (base.length >= 2 && t.first > 0) {
        const change = t.last / t.first - 1;
        if (change > 0.15) trend = `subindo ${Math.round(change * 100)}%`;
        else if (change < -0.15) trend = `caindo ${Math.round(-change * 100)}%`;
      }
      return { id, name: cat?.name ?? id, icon: cat?.icon ?? 'ellipse', color: cat?.color ?? C.muted, ref: cat?.reference, avg, share: income ? avg / income : 0, trend };
    })
    .sort((a, b) => b.avg - a.avg);
}
