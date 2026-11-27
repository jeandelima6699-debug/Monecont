import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { formatDateBR } from '@/core';
import { useFinance } from '@/store/useFinance';
import { Button, Card, Chips, Empty, Field, Money, Screen, Spread, T, type IconName } from '@/ui/components';
import { C } from '@/ui/theme';

export default function EditTransaction() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const s = useFinance();
  const t = s.transactions.find((x) => x.id === id);
  const [description, setDescription] = useState(t?.description ?? '');
  const [categoryId, setCategoryId] = useState(t?.categoryId ?? 'outros');
  const [confirmDelete, setConfirmDelete] = useState(false);

  if (!t) {
    return (
      <Screen title="Transação" back>
        <Empty icon="alert-circle" title="Transação não encontrada" body="Ela pode ter sido apagada." />
      </Screen>
    );
  }
  const cats = s.categories.filter((c) => (t.amount > 0 ? c.group === 'renda' || c.group === 'movimentacao' : c.group !== 'renda'));

  return (
    <Screen title="Transação" back>
      <Card>
        <Spread>
          <T variant="small">{formatDateBR(t.date)}/{t.date.slice(0, 4)} · {t.source === 'manual' ? 'lançada à mão' : 'importada'}</T>
          <Money value={t.amount} sign color={t.amount > 0 ? C.mint : C.text} />
        </Spread>
        <Field label="Descrição" value={description} onChangeText={setDescription} />
      </Card>
      <T variant="label">Categoria</T>
      <Chips options={cats.map((c) => ({ value: c.id, label: c.name, icon: c.icon as IconName, color: c.color }))} value={categoryId} onChange={setCategoryId} />
      {categoryId !== t.categoryId && <T variant="small">O app vai lembrar dessa categoria para este estabelecimento.</T>}
      <Button
        label="Salvar"
        onPress={() => {
          s.updateTransaction(t.id, { description: description.trim() || t.description, categoryId });
          router.back();
        }}
      />
      {confirmDelete ? (
        <Card variant="alert">
          <T>Apagar esta transação? Não dá para desfazer.</T>
          <Button
            label="Sim, apagar"
            variant="danger"
            onPress={() => {
              s.deleteTransaction(t.id);
              router.back();
            }}
          />
          <Button label="Cancelar" variant="ghost" onPress={() => setConfirmDelete(false)} />
        </Card>
      ) : (
        <Button label="Apagar transação" variant="danger" onPress={() => setConfirmDelete(true)} />
      )}
    </Screen>
  );
}
