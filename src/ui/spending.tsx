import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { formatBRL, monthLabel, spendByCategory, type FinanceState, type MonthKey } from '@/core';

import { Donut, type DonutPart } from './charts';
import { Card, Money, T, tap, type IconName } from './components';
import { C, S } from './theme';

const MAX_SLICES = 5;

/**
 * "Para onde foi seu dinheiro": pizza dos gastos do mês por categoria.
 * As 5 maiores categorias e o resto junto em "Outras". Tocar numa linha destaca a fatia.
 */
export function SpendingDonut({ state, month, onEmpty }: { state: FinanceState; month: MonthKey; onEmpty?: () => void }) {
  const [sel, setSel] = useState<string | null>(null);
  const all = spendByCategory(state, month);
  const total = all.reduce((a, c) => a + c.amount, 0);

  if (total === 0) {
    return (
      <Card>
        <T variant="h3">Para onde vai seu dinheiro</T>
        <View style={{ alignItems: 'center', paddingVertical: S.sm }}>
          <Donut parts={[]} size={150} thickness={18}>
            <Ionicons name="pie-chart-outline" size={30} color={C.faint} />
          </Donut>
        </View>
        <T variant="muted" style={{ textAlign: 'center' }}>
          Lance seus gastos e a pizza se monta sozinha: você vê na hora onde o dinheiro está indo.
        </T>
        {onEmpty ? (
          <T variant="small" color={C.gold} style={{ textAlign: 'center' }} onPress={onEmpty}>
            Lançar o primeiro gasto
          </T>
        ) : null}
      </Card>
    );
  }

  const top = all.slice(0, MAX_SLICES);
  const rest = all.slice(MAX_SLICES);
  const rows = [
    ...top.map((c) => ({ key: c.category.id, label: c.category.name, icon: c.category.icon as IconName, color: c.category.color, value: c.amount })),
    ...(rest.length
      ? [{ key: '__outras', label: `Outras (${rest.length})`, icon: 'ellipsis-horizontal' as IconName, color: C.faint, value: rest.reduce((a, c) => a + c.amount, 0) }]
      : []),
  ];
  const parts: DonutPart[] = rows.map((r) => ({ key: r.key, value: r.value, color: r.color }));
  const chosen = rows.find((r) => r.key === sel);

  return (
    <Card>
      <T variant="h3">Para onde foi seu dinheiro</T>
      <T variant="small">Gastos de {monthLabel(month, true)}, sem contar pagamento de fatura e transferências.</T>
      <View style={{ alignItems: 'center', paddingVertical: S.sm }}>
        <Donut parts={parts} selected={sel}>
          <View style={{ alignItems: 'center', maxWidth: 120 }}>
            <T variant="small" numberOfLines={1}>{chosen ? chosen.label : 'Total gasto'}</T>
            <Money value={chosen ? chosen.value : total} style={{ fontSize: 17 }} color={chosen ? chosen.color : C.text} />
            <T variant="small">{chosen ? `${Math.round((chosen.value / total) * 100)}% do total` : all.length === 1 ? '1 categoria' : `${all.length} categorias`}</T>
          </View>
        </Donut>
      </View>
      {rows.map((r) => {
        const pct = r.value / total;
        const on = sel === r.key;
        return (
          <Pressable
            key={r.key}
            onPress={() => {
              tap();
              setSel(on ? null : r.key);
            }}
            accessibilityRole="button"
            accessibilityState={{ selected: on }}
            accessibilityLabel={`${r.label}: ${formatBRL(r.value)}, ${Math.round(pct * 100)}%`}
            style={({ pressed }) => [
              { flexDirection: 'row', alignItems: 'center', gap: S.md, paddingVertical: 9, paddingHorizontal: 8, borderRadius: 12 },
              on && { backgroundColor: C.surface2 },
              pressed && { opacity: 0.75 },
            ]}>
            <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: r.color }} />
            <Ionicons name={r.icon} size={16} color={r.color} />
            <T variant="bodyStrong" style={{ flex: 1 }} numberOfLines={1}>
              {r.label}
            </T>
            <T variant="small" style={{ width: 38, textAlign: 'right' }}>{`${Math.round(pct * 100)}%`}</T>
            <Money value={r.value} style={{ minWidth: 92, textAlign: 'right' }} />
          </Pressable>
        );
      })}
    </Card>
  );
}
