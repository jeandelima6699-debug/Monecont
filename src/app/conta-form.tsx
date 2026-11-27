import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { useToday } from '@/store/derived';
import { useFinance } from '@/store/useFinance';
import { Button, Card, Chips, Field, MoneyField, Screen, T, type IconName } from '@/ui/components';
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

  const dueISO = parseBR(due);
  const valid = name.trim() && amount > 0 && dueISO;
  const cats = s.categories.filter((c) => c.group === 'essencial' || c.group === 'estilo');

  return (
    <Screen title={bill ? 'Editar conta' : 'Nova conta'} back>
      <T variant="muted">Para contas que não se repetem todo mês: IPVA, IPTU, matrícula, boleto avulso.</T>
      <Card>
        <Field label="Nome" value={name} onChangeText={setName} placeholder="Ex.: IPVA" />
        <MoneyField label="Valor" value={amount} onChange={setAmount} />
        <Field label="Vencimento (dd/mm/aaaa)" value={due} onChangeText={setDue} keyboardType="numbers-and-punctuation" />
        {!dueISO && <T variant="small" color={C.coral}>Data inválida.</T>}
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
      {bill && (
        <Button
          label="Apagar conta"
          variant="danger"
          onPress={() => {
            s.deleteBill(bill.id);
            router.back();
          }}
        />
      )}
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
