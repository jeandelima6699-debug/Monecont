import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import type { RecurrenceKind } from '@/core';
import { useFinance } from '@/store/useFinance';
import { Button, Card, Chips, Field, MoneyField, Screen, T, type IconName } from '@/ui/components';

export default function FixaForm() {
  const { id, categoria } = useLocalSearchParams<{ id?: string; categoria?: string }>();
  const s = useFinance();
  const r = id ? s.recurrences.find((x) => x.id === id) : undefined;
  const [kind, setKind] = useState<RecurrenceKind>(r?.kind ?? 'despesa');
  const [name, setName] = useState(r?.name ?? '');
  const [amount, setAmount] = useState(r ? Math.abs(r.amount) : 0);
  const [day, setDay] = useState(String(r?.dayOfMonth ?? 10));
  const [categoryId, setCategoryId] = useState(r?.categoryId ?? categoria ?? (kind === 'receita' ? 'salario' : 'moradia'));
  const [variable, setVariable] = useState(r?.variable ?? false);
  const [source, setSource] = useState(r?.cardId ? `card:${r.cardId}` : `acc:${r?.accountId ?? s.accounts[0]?.id ?? ''}`);
  const [reminder, setReminder] = useState(r?.reminderDaysBefore ?? 2);
  const [active, setActive] = useState(r?.active ?? true);

  const cats = s.categories.filter((c) => (kind === 'receita' ? c.group === 'renda' : c.group === 'essencial' || c.group === 'estilo'));
  const dayN = Math.min(31, Math.max(1, Number(day) || 1));
  const sources = [
    ...s.accounts.map((a) => ({ value: `acc:${a.id}`, label: a.name, icon: 'wallet' as IconName })),
    ...(kind === 'despesa' ? s.cards.map((c) => ({ value: `card:${c.id}`, label: c.name, icon: 'card' as IconName })) : []),
  ];

  return (
    <Screen title={r ? 'Editar fixa' : 'Nova fixa'} back>
      <Chips
        options={[
          { value: 'despesa', label: 'Despesa' },
          { value: 'receita', label: 'Receita' },
        ]}
        value={kind}
        onChange={(k) => {
          setKind(k);
          setCategoryId(k === 'receita' ? 'salario' : 'moradia');
        }}
      />
      <Card>
        <Field label="Nome" value={name} onChangeText={setName} placeholder={kind === 'receita' ? 'Salário' : 'Ex.: Aluguel, Internet'} />
        <MoneyField label={variable ? 'Valor médio' : 'Valor'} value={amount} onChange={setAmount} />
        <Field label="Dia do mês" value={day} onChangeText={setDay} keyboardType="number-pad" maxLength={2} />
      </Card>
      {kind === 'despesa' && (
        <Chips
          options={[
            { value: 'fixo', label: 'Valor fixo' },
            { value: 'variavel', label: 'Valor varia (luz, água)' },
          ]}
          value={variable ? 'variavel' : 'fixo'}
          onChange={(v) => setVariable(v === 'variavel')}
        />
      )}
      <T variant="label">Categoria</T>
      <Chips options={cats.map((c) => ({ value: c.id, label: c.name, icon: c.icon as IconName, color: c.color }))} value={categoryId} onChange={setCategoryId} />
      {sources.length > 0 && (
        <>
          <T variant="label">{kind === 'receita' ? 'Cai em' : 'Pago com'}</T>
          <Chips options={sources} value={source} onChange={setSource} />
        </>
      )}
      {kind === 'despesa' && !source.startsWith('card:') && (
        <>
          <T variant="label">Lembrete</T>
          <Chips options={[0, 1, 2, 3, 5].map((d) => ({ value: d, label: d === 0 ? 'Só no dia' : `${d} dia(s) antes` }))} value={reminder} onChange={setReminder} />
        </>
      )}
      {r && (
        <Chips
          options={[
            { value: 'on', label: 'Ativa' },
            { value: 'off', label: 'Pausada / cancelada' },
          ]}
          value={active ? 'on' : 'off'}
          onChange={(v) => setActive(v === 'on')}
        />
      )}
      <Button
        label="Salvar"
        disabled={!name.trim() || amount <= 0}
        onPress={() => {
          s.upsertRecurrence({
            id: r?.id,
            name: name.trim(),
            kind,
            amount: kind === 'despesa' ? -amount : amount,
            dayOfMonth: dayN,
            categoryId,
            variable,
            active,
            reminderDaysBefore: reminder,
            matchKey: r?.matchKey,
            accountId: source.startsWith('acc:') ? source.slice(4) || undefined : undefined,
            cardId: source.startsWith('card:') ? source.slice(5) : undefined,
          });
          router.back();
        }}
      />
      {r && (
        <Button
          label="Apagar"
          variant="danger"
          onPress={() => {
            s.deleteRecurrence(r.id);
            router.back();
          }}
        />
      )}
    </Screen>
  );
}
