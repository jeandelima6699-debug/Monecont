import { router } from 'expo-router';
import { View } from 'react-native';

import { categoryById, formatDateBR } from '@/core';
import { useFinance } from '@/store/useFinance';
import { Button, Card, Chips, Empty, Money, Screen, Spread, T, type IconName } from '@/ui/components';

export default function Revisar() {
  const s = useFinance();
  const pending = s.transactions.filter((t) => t.needsReview);
  const t = pending[0];

  if (!t) {
    return (
      <Screen title="Revisão" back>
        <Empty icon="checkmark-done" title="Tudo revisado" body="O app aprendeu com suas escolhas e vai acertar sozinho da próxima vez." action="Voltar ao início" onAction={() => router.replace('/')} />
      </Screen>
    );
  }
  const cats = s.categories.filter((c) => (t.amount > 0 ? c.group === 'renda' || c.group === 'movimentacao' : c.group !== 'renda'));
  const current = categoryById(s.categories, t.categoryId);

  return (
    <Screen title="Revisão" subtitle={`${pending.length} para confirmar`} back>
      <T variant="muted">Escolha a categoria certa. Transações do mesmo lugar recebem a mesma categoria automaticamente.</T>
      <Card>
        <Spread>
          <T variant="small">{formatDateBR(t.date)}</T>
          <Money value={t.amount} sign />
        </Spread>
        <T variant="h3">{t.description}</T>
        <T variant="small">Sugestão atual: {current.name}</T>
      </Card>
      <Chips
        options={cats.map((c) => ({ value: c.id, label: c.name, icon: c.icon as IconName, color: c.color }))}
        value={undefined}
        onChange={(id) => s.confirmReview(t.id, id)}
      />
      <View style={{ gap: 8 }}>
        <Button label={`Manter "${current.name}"`} variant="ghost" onPress={() => s.confirmReview(t.id)} />
      </View>
    </Screen>
  );
}
