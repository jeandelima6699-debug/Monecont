import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { View } from 'react-native';

import { addMonths, categoryById, formatDateBR, monthLabel, monthOf, RECENT_DAYS, statementEntries, type FinanceState, type StatementEntry } from '@/core';
import { useToday } from '@/store/derived';
import { useFinance } from '@/store/useFinance';
import { Card, Chips, Empty, ListRow, Money, Pill, Row, Screen, Spread, T, type IconName } from '@/ui/components';
import { C } from '@/ui/theme';

export default function Extrato() {
  const s = useFinance();
  const todayISO = useToday();
  const current = monthOf(todayISO);
  // Abre em "Recentes" (últimos 30 dias): o gasto de ontem aparece mesmo quando ontem foi no mês passado.
  const params = useLocalSearchParams<{ mes?: string }>();
  const [period, setPeriod] = useState<string>(params.mes && /^\d{4}-\d{2}$/.test(params.mes) ? params.mes : 'recentes');
  const [cat, setCat] = useState<string>('todas');
  const months = Array.from({ length: 6 }, (_, i) => addMonths(current, -i));

  const all = useMemo(
    () => statementEntries(s as FinanceState, period === 'recentes' ? { recent: todayISO } : { month: period }),
    [s, period, todayISO],
  );
  const list = all.filter((e) => cat === 'todas' || e.categoryId === cat);
  const counts = (e: StatementEntry) => categoryById(s.categories, e.categoryId).group !== 'movimentacao';
  const income = list.filter((e) => e.amount > 0 && counts(e)).reduce((a, e) => a + e.amount, 0);
  const out = list.filter((e) => e.amount < 0 && counts(e)).reduce((a, e) => a + e.amount, 0);
  const catIds = [...new Set(all.filter((e) => e.amount < 0 && counts(e)).map((e) => e.categoryId))];
  const cats = catIds.map((id) => categoryById(s.categories, id));

  const groups = new Map<string, StatementEntry[]>();
  for (const e of list) groups.set(e.date, [...(groups.get(e.date) ?? []), e]);

  return (
    <Screen title="Extrato" back>
      <Chips
        options={[{ value: 'recentes', label: 'Recentes', icon: 'time-outline' as IconName }, ...months.map((m) => ({ value: m, label: `${monthLabel(m)}/${m.slice(2, 4)}` }))]}
        value={period}
        onChange={(v) => {
          setPeriod(v);
          setCat('todas');
        }}
        wrap={false}
      />
      <Chips
        options={[{ value: 'todas', label: 'Todas' }, ...cats.map((c) => ({ value: c.id, label: c.name, icon: c.icon as IconName, color: c.color }))]}
        value={cat}
        onChange={setCat}
        wrap={false}
      />
      <Row>
        <Card variant="inner" style={{ flex: 1 }}>
          <T variant="small">Entradas</T>
          <Money value={income} color={C.mint} />
        </Card>
        <Card variant="inner" style={{ flex: 1 }}>
          <T variant="small">Saídas</T>
          <Money value={out} />
        </Card>
      </Row>
      <T variant="small">
        {period === 'recentes' ? `Últimos ${RECENT_DAYS} dias, de todos os meses. ` : ''}Compras parceladas aparecem no dia da compra com o valor total; cada parcela entra na fatura do seu mês. Pagamentos de fatura e aplicações não contam como gasto.
      </T>

      {list.length === 0 ? (
        <Empty icon="receipt" title="Nada por aqui" body={period === 'recentes' ? `Nenhum lançamento nos últimos ${RECENT_DAYS} dias. Lance um gasto pelo botão do meio.` : 'Nenhum lançamento neste mês. Lance um gasto pelo botão do meio.'} action="Lançar" onAction={() => router.push('/lancar')} />
      ) : (
        [...groups.entries()].map(([date, items]) => (
          <View key={date} style={{ gap: 6 }}>
            <T variant="label">{formatDateBR(date)}</T>
            <Card style={{ paddingVertical: 4 }}>
              {items.map((e, i) => {
                const c = categoryById(s.categories, e.categoryId);
                if (e.kind === 'plan') {
                  const p = e.plan;
                  const cardName = s.cards.find((x) => x.id === p.cardId)?.name ?? 'cartão';
                  return (
                    <ListRow
                      key={e.id}
                      last={i === items.length - 1}
                      icon={c.icon as IconName}
                      iconColor={c.color}
                      title={p.description}
                      subtitle={
                        <Row>
                          <T variant="small">{c.name}</T>
                          <Pill tone="blue">{`${p.total}x`}</Pill>
                          <Pill tone="blue">{cardName}</Pill>
                        </Row>
                      }
                      right={<Money value={e.amount} sign color={C.text} />}
                      onPress={() => router.push('/cartoes')}
                    />
                  );
                }
                const t = e.tx;
                const tags = [
                  t.installment ? `${t.installment.number}/${t.installment.total}` : '',
                  t.recurrenceId ? 'fixa' : '',
                  t.cardId ? s.cards.find((x) => x.id === t.cardId)?.name ?? 'cartão' : '',
                ].filter(Boolean);
                return (
                  <ListRow
                    key={t.id}
                    last={i === items.length - 1}
                    icon={c.icon as IconName}
                    iconColor={c.color}
                    title={t.description}
                    subtitle={
                      <Row>
                        <T variant="small">{c.name}</T>
                        {tags.map((x) => (
                          <Pill key={x} tone="blue">{x}</Pill>
                        ))}
                        {t.needsReview ? <Pill tone="amber">revisar</Pill> : null}
                        {t.inOpeningBalance ? <Pill tone="blue">já no saldo</Pill> : null}
                      </Row>
                    }
                    right={<Money value={t.amount} sign color={t.amount > 0 ? C.mint : c.group === 'movimentacao' ? C.muted : C.text} />}
                    onPress={() => router.push({ pathname: '/transacao/[id]', params: { id: t.id } })}
                  />
                );
              })}
            </Card>
          </View>
        ))
      )}
      <Spread>
        <T variant="small">{list.length === 1 ? '1 lançamento' : `${list.length} lançamentos`}</T>
      </Spread>
    </Screen>
  );
}
