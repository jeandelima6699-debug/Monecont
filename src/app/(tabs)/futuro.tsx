import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { View } from 'react-native';

import { formatBRL, monthLabel, monthYearLabel, projectTimeline, upcomingReliefs, type FinanceState } from '@/core';
import { useToday } from '@/store/derived';
import { useFinance } from '@/store/useFinance';
import { BalanceBars } from '@/ui/charts';
import { Button, Card, Chips, ListRow, Money, Pill, Screen, SectionHeader, Spread, T } from '@/ui/components';
import { C, S } from '@/ui/theme';

const SCENARIOS = [
  { value: 0, label: 'Como está' },
  { value: -0.1, label: 'Variável -10%' },
  { value: -0.2, label: 'Variável -20%' },
  { value: -0.3, label: 'Variável -30%' },
];

export default function Futuro() {
  const s = useFinance();
  const todayISO = useToday();
  const month = todayISO.slice(0, 7);
  const [factor, setFactor] = useState(0);
  const timeline = useMemo(() => projectTimeline(s as FinanceState, month, { variableFactor: factor }), [s, month, factor]);
  const base = useMemo(() => projectTimeline(s as FinanceState, month), [s, month]);
  const [selected, setSelected] = useState(month);
  const sel = timeline.find((m) => m.month === selected) ?? timeline[0];
  const negatives = timeline.filter((m) => m.balance < 0);
  const reliefs = upcomingReliefs(s as FinanceState, month, 12);
  const gain = timeline.reduce((a, m) => a + m.balance, 0) - base.reduce((a, m) => a + m.balance, 0);

  return (
    <Screen title="Linha do tempo" subtitle="Próximos 12 meses">
      <Card>
        <T variant="small">Sobra prevista por mês · toque numa barra</T>
        <BalanceBars data={timeline} selected={selected} onSelect={setSelected} />
      </Card>

      <Chips options={SCENARIOS} value={factor} onChange={setFactor} wrap={false} />
      {factor !== 0 && (
        <Card variant="inner">
          <T>
            Cortando {Math.round(-factor * 100)}% do gasto variável, você teria <T variant="bodyStrong" color={C.mint}>{formatBRL(gain)}</T> a mais em 12 meses.
          </T>
        </Card>
      )}

      {negatives.length > 0 && factor === 0 && (
        <Card variant="alert">
          <Spread>
            <T variant="bodyStrong" color={C.coral}>
              {negatives.length === 1 ? `${cap(monthLabel(negatives[0].month, true))} fecha no vermelho` : `${negatives.length} meses fecham no vermelho`}
            </T>
            <Pill tone="coral">{formatBRL(Math.min(...negatives.map((m) => m.balance)))}</Pill>
          </Spread>
          <T variant="muted">Veja o detalhe do mês abaixo e use os cenários para testar ajustes.</T>
        </Card>
      )}

      <Card>
        <Spread>
          <T variant="h3">{cap(monthLabel(sel.month, true))} {sel.month.slice(0, 4)}</T>
          <Money value={sel.balance} color={sel.balance < 0 ? C.coral : C.mint} sign />
        </Spread>
        <Line label="Renda prevista" value={sel.income} positive />
        <Line label="Despesas fixas" value={-sel.fixed} />
        <Line label="Parcelas de cartão" value={-sel.installments} />
        <Line label="Contas avulsas" value={-sel.bills} />
        <Line label="Metas (guardar)" value={-sel.goals} />
        <Line label={sel.isCurrent ? 'Gastos variáveis' : 'Variável (sua média)'} value={-sel.variable} />
      </Card>

      {reliefs.length > 0 && (
        <>
          <SectionHeader title="Folgas chegando" />
          <Card>
            {reliefs.map((r, i) => (
              <ListRow
                key={r.plan.id}
                last={i === reliefs.length - 1}
                icon="lock-open"
                iconColor={C.mint}
                title={`${r.plan.description} termina`}
                subtitle={`Livre a partir de ${monthYearLabel(r.freeFrom)}`}
                right={<Money value={r.amount} sign color={C.mint} />}
              />
            ))}
          </Card>
        </>
      )}

      <View style={{ gap: S.sm }}>
        <Button label="Simular uma compra" icon="calculator" variant="ghost" onPress={() => router.push('/simulador')} />
        <Button label="Ver cartões e parcelas" icon="card" variant="ghost" onPress={() => router.push('/cartoes')} />
      </View>
    </Screen>
  );
}

function Line({ label, value, positive }: { label: string; value: number; positive?: boolean }) {
  return (
    <Spread>
      <T variant="muted" style={{ flex: 1 }}>{label}</T>
      <Money value={value} color={positive ? C.mint : value === 0 ? C.faint : C.text} />
    </Spread>
  );
}

const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
