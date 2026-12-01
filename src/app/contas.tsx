import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { formatBRL, formatDateBR, monthLabel, type Payment } from '@/core';
import { useOverview } from '@/store/derived';
import { useFinance } from '@/store/useFinance';
import { Button, Card, Chips, Empty, ListRow, Money, Pill, Screen, SectionHeader, Spread, T } from '@/ui/components';
import { C } from '@/ui/theme';

export default function Contas() {
  const s = useFinance();
  const o = useOverview();
  const [filter, setFilter] = useState<'abertas' | 'pagas'>('abertas');
  const [notice, setNotice] = useState<{ text: string; tone: 'ok' | 'warn' } | null>(null);
  const list = o.payments.filter((p) => (filter === 'abertas' ? !p.paid : p.paid));
  const overdue = list.filter((p) => p.overdue);
  const rest = list.filter((p) => !p.overdue);
  const total = list.reduce((a, p) => a + p.amount, 0);

  const pay = (p: Payment) => {
    setNotice(null);
    if (p.kind === 'conta') s.markBillPaid(p.refId);
    else if (p.kind === 'fixa') s.markRecurrencePaid(p.refId, p.month);
    else s.markInvoicePaid(p.refId, p.month, p.amount);
  };

  const undo = (p: Payment) => {
    const r = s.unmarkPaid({ kind: p.kind, refId: p.refId, month: p.month });
    setNotice(
      r.fromStatement
        ? { tone: 'warn', text: `“${p.name}” aparece paga no extrato que você importou, por isso continua como paga.` }
        : {
            tone: 'ok',
            text: `“${p.name}” voltou para Em aberto${r.removed ? ` e o lançamento de ${formatBRL(p.amount)} saiu do extrato` : ''}.`,
          },
    );
  };

  // Toque na conta abre onde ela é editada.
  const open = (p: Payment) => {
    if (p.kind === 'conta') router.push({ pathname: '/conta-form', params: { id: p.refId } });
    else if (p.kind === 'fixa') router.push({ pathname: '/fixa-form', params: { id: p.refId } });
    else router.push('/cartoes');
  };

  const row = (p: Payment, i: number, arr: Payment[]) => (
    <ListRow
      key={p.key}
      last={i === arr.length - 1}
      onPress={() => open(p)}
      icon={p.kind === 'fatura' ? 'card' : p.kind === 'fixa' ? 'repeat' : 'receipt'}
      iconColor={p.overdue ? C.coral : p.paid ? C.mint : p.kind === 'fatura' ? C.blue : C.gold}
      title={p.name}
      subtitle={
        <T variant="small" color={p.overdue ? C.coral : C.muted}>
          {p.overdue ? 'Atrasada' : p.paid ? 'Vencimento' : 'Vence'} {formatDateBR(p.dueDate)} · {monthLabel(p.month)}
        </T>
      }
      right={
        <View style={{ alignItems: 'flex-end', gap: 4 }}>
          <Money value={p.amount} />
          {!p.paid ? (
            <Button label="Paguei" variant="ghost" onPress={() => pay(p)} style={{ paddingVertical: 4, paddingHorizontal: 10 }} />
          ) : (
            <>
              <Pill tone="mint" icon="checkmark">paga</Pill>
              <Button label="Desfazer" variant="ghost" icon="arrow-undo" onPress={() => undo(p)} style={{ paddingVertical: 4, paddingHorizontal: 10 }} />
            </>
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
        onChange={(f) => {
          setFilter(f);
          setNotice(null);
        }}
      />
      {notice ? (
        <Card variant="inner">
          <T variant="small" color={notice.tone === 'ok' ? C.mint : C.amber}>{notice.text}</T>
        </Card>
      ) : null}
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
        Marcar como paga cria o lançamento automaticamente. Toque numa conta para corrigir nome, valor ou vencimento; marcou paga sem querer? Use Desfazer na aba Pagas.
      </T>
    </Screen>
  );
}
