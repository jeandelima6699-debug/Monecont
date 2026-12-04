import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { addMonths, emergencyTarget, formatBRL, monthDiff, monthYearLabel, type FinanceState, type GoalKind } from '@/core';
import { useToday } from '@/store/derived';
import { useFinance } from '@/store/useFinance';
import { Button, Card, Chips, Field, MoneyField, Screen, T, type IconName } from '@/ui/components';
import { C } from '@/ui/theme';

const KINDS: { value: GoalKind; label: string; icon: IconName }[] = [
  { value: 'reserva', label: 'Reserva de emergência', icon: 'shield-checkmark' },
  { value: 'divida', label: 'Quitar dívida', icon: 'unlink' },
  { value: 'compra', label: 'Compra', icon: 'bag-check' },
  { value: 'viagem', label: 'Viagem', icon: 'airplane' },
  { value: 'aposentadoria', label: 'Aposentadoria', icon: 'sunny' },
  { value: 'outra', label: 'Outra', icon: 'flag' },
];

export default function MetaForm() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const s = useFinance();
  const todayISO = useToday();
  const month = todayISO.slice(0, 7);
  const goal = id ? s.goals.find((g) => g.id === id) : undefined;
  const suggestedReserve = emergencyTarget(s as FinanceState, month);
  const [kind, setKind] = useState<GoalKind>(goal?.kind ?? (s.goals.some((g) => g.kind === 'reserva') ? 'compra' : 'reserva'));
  const [name, setName] = useState(goal?.name ?? (kind === 'reserva' ? 'Reserva de emergência' : ''));
  const [target, setTarget] = useState(goal?.target ?? (kind === 'reserva' ? suggestedReserve : 0));
  const [saved, setSaved] = useState(goal?.saved ?? 0);
  const [monthly, setMonthly] = useState(goal?.monthlyContribution ?? 0);
  const [months, setMonths] = useState<number | undefined>(goal?.deadline ? Math.max(1, monthDiff(month, goal.deadline)) : undefined);
  const [rate, setRate] = useState(goal?.interestRate ? String(goal.interestRate).replace('.', ',') : '');
  const [formKey, setFormKey] = useState(0);

  const deadline = months ? addMonths(month, months) : undefined;
  const needed = months ? Math.max(0, Math.ceil((target - saved) / months)) : null;

  return (
    <Screen title={goal ? 'Editar meta' : 'Nova meta'} back>
      <Chips
        options={KINDS}
        value={kind}
        onChange={(k) => {
          setKind(k);
          if (!goal) {
            const label = KINDS.find((x) => x.value === k)!.label;
            setName(k === 'outra' || k === 'compra' ? '' : label);
            if (k === 'reserva') {
              setTarget(suggestedReserve);
              setFormKey((x) => x + 1);
            }
          }
        }}
      />
      {kind === 'reserva' && suggestedReserve > 0 && (
        <Card variant="insight">
          <T variant="small">
            Sugestão do consultor: {formatBRL(suggestedReserve)}, que são 6 meses do seu custo de vida. Reserva fica em aplicação de liquidez diária, não em
            renda variável.
          </T>
        </Card>
      )}
      <Card key={formKey}>
        <Field label="Nome" value={name} onChangeText={setName} placeholder="Ex.: Notebook novo" />
        <MoneyField label={kind === 'divida' ? 'Valor da dívida' : 'Valor da meta'} value={target} onChange={setTarget} />
        <MoneyField label={kind === 'divida' ? 'Já quitado' : 'Já guardado'} value={saved} onChange={setSaved} />
        {kind !== 'divida' ? (
          <T variant="small">O que já estava separado antes. Não mexe no saldo das contas; para tirar da conta agora, use os botões da meta.</T>
        ) : null}
        <MoneyField label="Quanto vai guardar por mês" value={monthly} onChange={setMonthly} />
        {kind === 'divida' && <Field label="Juros ao mês (%)" value={rate} onChangeText={setRate} keyboardType="decimal-pad" placeholder="Ex.: 12,5" />}
      </Card>
      <T variant="label">Prazo</T>
      <Chips
        options={[{ value: 0, label: 'Sem prazo' }, ...[6, 12, 18, 24, 36].map((m) => ({ value: m, label: `${m} meses` }))]}
        value={months ?? 0}
        onChange={(v) => setMonths(v || undefined)}
      />
      {needed !== null && deadline && (
        <Card variant="inner">
          <T>
            Para chegar em {monthYearLabel(deadline)}, guarde <T variant="bodyStrong" color={C.gold}>{formatBRL(needed)}</T> por mês.
          </T>
          {monthly < needed && <Button label={`Usar ${formatBRL(needed)}/mês`} variant="ghost" onPress={() => { setMonthly(needed); setFormKey((x) => x + 1); }} />}
        </Card>
      )}
      <Button
        label="Salvar meta"
        disabled={!name.trim() || target <= 0}
        onPress={() => {
          s.upsertGoal({
            id: goal?.id,
            name: name.trim(),
            kind,
            target,
            saved,
            monthlyContribution: monthly,
            deadline,
            interestRate: rate ? Number(rate.replace(',', '.')) : undefined,
          });
          router.back();
        }}
      />
      {goal && (
        <Button
          label="Apagar meta"
          variant="danger"
          onPress={() => {
            s.deleteGoal(goal.id);
            router.back();
          }}
        />
      )}
    </Screen>
  );
}
