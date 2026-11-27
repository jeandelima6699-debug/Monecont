import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { View } from 'react-native';

import { addMonths, categoryById, formatDateBR, monthLabel, monthOf, spendByCategory, type FinanceState } from '@/core';
import { useToday } from '@/store/derived';
import { useFinance } from '@/store/useFinance';
import { Card, Chips, Empty, ListRow, Money, Pill, Row, Screen, Spread, T, type IconName } from '@/ui/components';
import { C } from '@/ui/theme';

export default function Extrato() {
  const s = useFinance();
  const todayISO = useToday();
  const current = monthOf(todayISO);
  const [month, setMonth] = useState(current);
  const [cat, setCat] = useState<string>('todas');
  const months = Array.from({ length: 6 }, (_, i) => addMonths(current, -i));

  const list = useMemo(
    () => s.transactions.filter((t) => monthOf(t.date) === month && (cat === 'todas' || t.categoryId === cat)),
    [s.transactions, month, cat],
  );
  const cats = spendByCategory(s as FinanceState, month);
  const income = list.filter((t) => t.amount > 0 && categoryById(s.categories, t.categoryId).group !== 'movimentacao').reduce((a, t) => a + t.amount, 0);
  const out = list.filter((t) => t.amount < 0 && categoryById(s.categories, t.categoryId).group !== 'movimentacao').reduce((a, t) => a + t.amount, 0);

  const groups = new Map<string, typeof list>();
  for (const t of list) groups.set(t.date, [...(groups.get(t.date) ?? []), t]);

  return (
    <Screen title="Extrato" back>
      <Chips options={months.map((m) => ({ value: m, label: `${monthLabel(m)}/${m.slice(2, 4)}` }))} value={month} onChange={setMonth} wrap={false} />
      <Chips
        options={[{ value: 'todas', label: 'Todas' }, ...cats.map((c) => ({ value: c.category.id, label: c.category.name, icon: c.category.icon as IconName, color: c.category.color }))]}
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
      <T variant="small">Parcelas de cartão aparecem na linha do tempo e no total por categoria. Pagamentos de fatura e aplicações não contam como gasto.</T>

      {list.length === 0 ? (
        <Empty icon="receipt" title="Nada por aqui" body="Nenhuma transação neste mês. Lance um gasto ou importe o extrato." action="Lançar" onAction={() => router.push('/lancar')} />
      ) : (
        [...groups.entries()].map(([date, items]) => (
          <View key={date} style={{ gap: 6 }}>
            <T variant="label">{formatDateBR(date)}</T>
            <Card style={{ paddingVertical: 4 }}>
              {items.map((t, i) => {
                const c = categoryById(s.categories, t.categoryId);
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
                        {t.needsReview ? <Pill tone="gold">revisar</Pill> : null}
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
        <T variant="small">{list.length} transações</T>
      </Spread>
    </Screen>
  );
}
