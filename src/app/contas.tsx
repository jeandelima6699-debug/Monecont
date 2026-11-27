import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { formatDateBR, monthLabel, type Payment } from '@/core';
import { useOverview } from '@/store/derived';
import { useFinance } from '@/store/useFinance';
import { Button, Card, Chips, Empty, ListRow, Money, Pill, Screen, SectionHeader, Spread, T } from '@/ui/components';
import { C } from '@/ui/theme';

export default function Contas() {
  const s = useFinance();
  const o = useOverview();
  const [filter, setFilter] = useState<'abertas' | 'pagas'>('abertas');
  const list = o.payments.filter((p) => (filter === 'abertas' ? !p.paid : p.paid));
  const overdue = list.filter((p) => p.overdue);
  const rest = list.filter((p) => !p.overdue);
  const total = list.reduce((a, p) => a + p.amount, 0);

  const pay = (p: Payment) => {
    if (p.kind === 'conta') s.markBillPaid(p.refId);
    else if (p.kind === 'fixa') s.markRecurrencePaid(p.refId, p.month);
    else s.markInvoicePaid(p.refId, p.month, p.amount);
  };

  const row = (p: Payment, i: number, arr: Payment[]) => (
    <ListRow
      key={p.key}
      last={i === arr.length - 1}
      icon={p.kind === 'fatura' ? 'card' : p.kind === 'fixa' ? 'repeat' : 'receipt'}
      iconColor={p.overdue ? C.coral : p.paid ? C.mint : p.kind === 'fatura' ? C.blue : C.gold}
      title={p.name}
      subtitle={
        <T variant="small" color={p.overdue ? C.coral : C.muted}>
          {p.paid ? 'Paga' : p.overdue ? 'Atrasada' : 'Vence'} {formatDateBR(p.dueDate)} · {monthLabel(p.month)}
        </T>
      }
      right={
        <View style={{ alignItems: 'flex-end', gap: 4 }}>
          <Money value={p.amount} />
          {!p.paid ? (
            <Button label="Paguei" variant="ghost" onPress={() => pay(p)} style={{ paddingVertical: 4, paddingHorizontal: 10 }} />
          ) : (
            <Pill tone="mint" icon="checkmark">paga</Pill>
          )}
        </View>
      }
    />
  );

  return (
    <Screen title="Contas a pagar" back>
      <Chips
        options={[
          { value: 'abertas', label: 'Em aberto' },
          { value: 'pagas', label: 'Pagas' },
        ]}
        value={filter}
        onChange={setFilter}
      />
      <Card variant="inner">
        <Spread>
          <T variant="muted">{filter === 'abertas' ? 'Total em aberto' : 'Total pago'}</T>
          <Money value={total} />
        </Spread>
      </Card>

      {list.length === 0 ? (
        <Empty
          icon="calendar"
          title={filter === 'abertas' ? 'Nenhuma conta em aberto' : 'Nada pago ainda'}
          body="Contas fixas, faturas e contas avulsas aparecem aqui com lembrete antes do vencimento."
        />
      ) : (
        <>
          {overdue.length > 0 && (
            <>
              <SectionHeader title="Atrasadas" />
              <Card variant="alert">{overdue.map(row)}</Card>
            </>
          )}
          {rest.length > 0 && (
            <>
              {overdue.length > 0 && <SectionHeader title="Próximas" />}
              <Card>{rest.map(row)}</Card>
            </>
          )}
        </>
      )}

      <Button label="Nova conta avulsa" icon="add" onPress={() => router.push('/conta-form')} />
      <Button label="Gerenciar despesas fixas" icon="repeat" variant="ghost" onPress={() => router.push('/fixas')} />
      <T variant="small">
        Marcar como paga cria o lançamento automaticamente. Se a conta aparecer depois no extrato importado, o app reconhece e não duplica.
      </T>
    </Screen>
  );
}
