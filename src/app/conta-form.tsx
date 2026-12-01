import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { formatBRL, formatDateBR } from '@/core';
import { useToday } from '@/store/derived';
import { useFinance } from '@/store/useFinance';
import { Button, Card, Chips, Field, MoneyField, Pill, Screen, Spread, T, type IconName } from '@/ui/components';
import { C } from '@/ui/theme';

export default function ContaForm() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const s = useFinance();
  const todayISO = useToday();
  const bill = id ? s.bills.find((b) => b.id === id) : undefined;
  const [name, setName] = useState(bill?.name ?? '');
  const [amount, setAmount] = useState(bill ? Math.abs(bill.amount) : 0);
  const [due, setDue] = useState((bill?.dueDate ?? todayISO).split('-').reverse().join('/'));
  const [categoryId, setCategoryId] = useState(bill?.categoryId ?? 'impostos');
  const [reminder, setReminder] = useState(bill?.reminderDaysBefore ?? 3);
  const [barcode, setBarcode] = useState(bill?.barcode ?? '');
  const [confirmDelete, setConfirmDelete] = useState(false);

  const dueISO = parseBR(due);
  const valid = name.trim() && amount > 0 && dueISO;
  const cats = s.categories.filter((c) => c.group === 'essencial' || c.group === 'estilo');
  const remove = (withPayment: boolean) => {
    if (!bill) return;
    s.deleteBill(bill.id, { withPayment });
    router.back();
  };

  return (
    <Screen title={bill ? 'Editar conta' : 'Nova conta'} back>
      {bill?.paid ? (
        <Card variant="inner">
          <Spread>
            <T variant="small" color={C.text}>{`Paga em ${formatDateBR(bill.paidAt ?? todayISO)}`}</T>
            <Pill tone="mint" icon="checkmark">paga</Pill>
          </Spread>
          <T variant="small">Se marcou sem querer, desmarque: o lançamento do pagamento sai do extrato e o valor volta para a conta.</T>
          <Button
            label="Desmarcar como paga"
            icon="arrow-undo"
            variant="ghost"
            onPress={() => s.unmarkPaid({ kind: 'conta', refId: bill.id, month: bill.dueDate.slice(0, 7) })}
          />
        </Card>
      ) : (
        <T variant="muted">Para contas que não se repetem todo mês: IPVA, IPTU, matrícula, boleto avulso.</T>
      )}
      <Card>
        <Field label="Nome" value={name} onChangeText={setName} placeholder="Ex.: IPVA" />
        <MoneyField label="Valor" value={amount} onChange={setAmount} />
        <Field label="Vencimento (dd/mm/aaaa)" value={due} onChangeText={setDue} keyboardType="numbers-and-punctuation" />
        {!dueISO ? (
          <T variant="small" color={C.coral}>Data inválida. Use dia/mês/ano, ex.: 10/12/2026.</T>
        ) : bill?.paid && dueISO !== bill.dueDate ? (
          <T variant="small">Só o vencimento muda; a data do pagamento continua {formatDateBR(bill.paidAt ?? todayISO)}.</T>
        ) : null}
        <Field label="Código de barras ou Pix (opcional)" value={barcode} onChangeText={setBarcode} placeholder="Cole aqui para copiar no dia" />
      </Card>
      <T variant="label">Categoria</T>
      <Chips options={cats.map((c) => ({ value: c.id, label: c.name, icon: c.icon as IconName, color: c.color }))} value={categoryId} onChange={setCategoryId} />
      <T variant="label">Lembrar</T>
      <Chips
        options={[0, 1, 3, 5, 7].map((d) => ({ value: d, label: d === 0 ? 'Só no dia' : `${d} dia(s) antes` }))}
        value={reminder}
        onChange={setReminder}
      />
      <Button
        label="Salvar"
        disabled={!valid}
        onPress={() => {
          if (!dueISO) return;
          s.upsertBill({ id: bill?.id, name: name.trim(), amount: -amount, dueDate: dueISO, categoryId, reminderDaysBefore: reminder, barcode: barcode.trim() || undefined });
          router.back();
        }}
      />
      {bill && confirmDelete ? (
        <Card variant="alert">
          <T variant="bodyStrong">Apagar “{bill.name}”?</T>
          {bill.paid ? (
            <>
              <T variant="small" color={C.text}>
                {`Ela já foi marcada como paga: há um lançamento de ${formatBRL(Math.abs(bill.amount))} no extrato. Se a conta foi engano, apague o pagamento junto para o dinheiro voltar para a conta.`}
              </T>
              <Button label="Apagar a conta e o pagamento" variant="danger" onPress={() => remove(true)} />
              <Button label="Apagar só a conta" variant="ghost" onPress={() => remove(false)} />
            </>
          ) : (
            <Button label="Sim, apagar" variant="danger" onPress={() => remove(false)} />
          )}
          <Button label="Cancelar" variant="ghost" onPress={() => setConfirmDelete(false)} />
        </Card>
      ) : bill ? (
        <Button label="Apagar conta" variant="danger" onPress={() => setConfirmDelete(true)} />
      ) : null}
    </Screen>
  );
}

function parseBR(s: string): string | null {
  const m = s.trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (!m) return null;
  const d = new Date(+m[3], +m[2] - 1, +m[1]);
  if (d.getMonth() !== +m[2] - 1) return null;
  return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
}
