import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { useFinance } from '@/store/useFinance';
import { Button, Card, Field, MoneyField, Row, Screen, T } from '@/ui/components';
import { C } from '@/ui/theme';

const COLORS = ['#7C4DDB', '#E2742B', '#1F6FEB', '#C2185B', '#2E7D32', '#455A64'];

export default function CartaoForm() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const s = useFinance();
  const card = id ? s.cards.find((c) => c.id === id) : undefined;
  const [name, setName] = useState(card?.name ?? '');
  const [limit, setLimit] = useState(card?.limit ?? 0);
  const [closing, setClosing] = useState(String(card?.closingDay ?? ''));
  const [due, setDue] = useState(String(card?.dueDay ?? ''));
  const [color, setColor] = useState(card?.color ?? COLORS[0]);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const closingN = Number(closing);
  const dueN = Number(due);
  const valid = name.trim() && closingN >= 1 && closingN <= 31 && dueN >= 1 && dueN <= 31;

  return (
    <Screen title={card ? 'Editar cartão' : 'Novo cartão'} back>
      <Card>
        <Field label="Nome" value={name} onChangeText={setName} placeholder="Ex.: Nubank" />
        <MoneyField label="Limite total" value={limit} onChange={setLimit} />
        <Row>
          <View style={{ flex: 1 }}>
            <Field label="Dia que fecha" value={closing} onChangeText={setClosing} keyboardType="number-pad" maxLength={2} />
          </View>
          <View style={{ flex: 1 }}>
            <Field label="Dia que vence" value={due} onChangeText={setDue} keyboardType="number-pad" maxLength={2} />
          </View>
        </Row>
        <T variant="label">Cor</T>
        <Row>
          {COLORS.map((c) => (
            <Pressable
              key={c}
              onPress={() => setColor(c)}
              accessibilityLabel={`Cor ${c}`}
              style={{ width: 32, height: 32, borderRadius: 10, backgroundColor: c, borderWidth: 2, borderColor: color === c ? C.gold : 'transparent' }}
            />
          ))}
        </Row>
      </Card>
      <Button
        label="Salvar"
        disabled={!valid}
        onPress={() => {
          s.upsertCard({ id: card?.id, name: name.trim(), limit, closingDay: closingN, dueDay: dueN, color });
          router.back();
        }}
      />
      {card &&
        (confirmDelete ? (
          <Card variant="alert">
            <T>Apagar o cartão e todos os parcelamentos dele? As transações já lançadas continuam no extrato.</T>
            <Button
              label="Sim, apagar"
              variant="danger"
              onPress={() => {
                s.deleteCard(card.id);
                router.back();
              }}
            />
            <Button label="Cancelar" variant="ghost" onPress={() => setConfirmDelete(false)} />
          </Card>
        ) : (
          <Button label="Apagar cartão" variant="danger" onPress={() => setConfirmDelete(true)} />
        ))}
    </Screen>
  );
}
