import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { View } from 'react-native';

import { addDays, categorize, formatBRL, invoiceDueMonth, monthYearLabel, splitInstallments, type ID } from '@/core';
import { useToday } from '@/store/derived';
import { useFinance } from '@/store/useFinance';
import { Button, Card, Chips, Field, IconBadge, MoneyField, Row, Screen, T, type IconName } from '@/ui/components';
import { C, S } from '@/ui/theme';

type Kind = 'despesa' | 'receita';

export default function Lancar() {
  const s = useFinance();
  const todayISO = useToday();
  const [kind, setKind] = useState<Kind>('despesa');
  const [amount, setAmount] = useState(0);
  const [description, setDescription] = useState('');
  const [categoryId, setCategoryId] = useState<ID | undefined>();
  const [touchedCategory, setTouchedCategory] = useState(false);
  const [when, setWhen] = useState<'hoje' | 'ontem' | 'outro'>('hoje');
  const [otherDate, setOtherDate] = useState(todayISO.split('-').reverse().join('/'));
  const [source, setSource] = useState<string>(s.accounts[0] ? `acc:${s.accounts[0].id}` : s.cards[0] ? `card:${s.cards[0].id}` : '');
  const [installments, setInstallments] = useState(1);
  const [savedMsg, setSavedMsg] = useState('');
  const [formKey, setFormKey] = useState(0);

  const cats = s.categories.filter((c) => (kind === 'receita' ? c.group === 'renda' : c.group === 'essencial' || c.group === 'estilo'));
  const guess = useMemo(() => (description.trim().length > 2 ? categorize(description, kind === 'despesa' ? -1 : 1, s.rules) : null), [description, kind, s.rules]);
  const effectiveCategory = touchedCategory ? categoryId : (guess && cats.some((c) => c.id === guess.categoryId) ? guess.categoryId : categoryId);

  const isCard = source.startsWith('card:');
  const card = isCard ? s.cards.find((c) => `card:${c.id}` === source) : undefined;
  const date = when === 'hoje' ? todayISO : when === 'ontem' ? addDays(todayISO, -1) : parseBR(otherDate);

  const sources = [
    ...s.accounts.map((a) => ({ value: `acc:${a.id}`, label: a.name, icon: 'wallet' as IconName })),
    ...s.cards.map((c) => ({ value: `card:${c.id}`, label: c.name, icon: 'card' as IconName })),
  ];

  const canSave = amount > 0 && !!effectiveCategory && !!date;

  const save = () => {
    if (!canSave || !date || !effectiveCategory) return;
    s.addTransaction({
      date,
      description: description.trim() || s.categories.find((c) => c.id === effectiveCategory)?.name || 'Lançamento',
      amount: kind === 'despesa' ? -amount : amount,
      categoryId: effectiveCategory,
      accountId: isCard ? undefined : source.slice(4),
      cardId: isCard ? source.slice(5) : undefined,
      installments: isCard && kind === 'despesa' ? installments : 1,
    });
    setSavedMsg(
      installments > 1 && isCard
        ? `Parcelado em ${installments}x de ${formatBRL(splitInstallments(amount, installments)[1])}. Já está na sua linha do tempo.`
        : `${kind === 'despesa' ? 'Despesa' : 'Receita'} de ${formatBRL(amount)} lançada.`,
    );
    setAmount(0);
    setDescription('');
    setCategoryId(undefined);
    setTouchedCategory(false);
    setInstallments(1);
    setFormKey((k) => k + 1);
  };

  return (
    <Screen title="Lançar" subtitle="Rápido: valor, categoria, pronto">
      <Card onPress={() => router.push('/importar')} variant="insight">
        <Row gap={S.md}>
          <IconBadge icon="cloud-upload" color={C.gold} size={40} />
          <View style={{ flex: 1 }}>
            <T variant="bodyStrong">Importar extrato ou fatura</T>
            <T variant="small">Prefere não anotar? Suba o arquivo do banco e o app faz o resto, sem duplicar nada.</T>
          </View>
        </Row>
      </Card>

      <Card key={formKey}>
        <Chips
          options={[
            { value: 'despesa', label: 'Despesa', icon: 'arrow-down' },
            { value: 'receita', label: 'Receita', icon: 'arrow-up' },
          ]}
          value={kind}
          onChange={(k) => {
            setKind(k);
            setCategoryId(undefined);
            setTouchedCategory(false);
          }}
        />
        <MoneyField label="Valor" value={amount} onChange={setAmount} big />
        <Field label="Descrição" value={description} onChangeText={setDescription} placeholder={kind === 'despesa' ? 'Ex.: iFood, mercado, Uber' : 'Ex.: salário, freela'} />

        <T variant="label">Categoria{guess && !touchedCategory && effectiveCategory === guess.categoryId ? ' · sugerida' : ''}</T>
        <Chips
          options={cats.map((c) => ({ value: c.id, label: c.name, icon: c.icon as IconName, color: c.color }))}
          value={effectiveCategory}
          onChange={(v) => {
            setCategoryId(v);
            setTouchedCategory(true);
          }}
        />

        <T variant="label">Quando</T>
        <Chips
          options={[
            { value: 'hoje', label: 'Hoje' },
            { value: 'ontem', label: 'Ontem' },
            { value: 'outro', label: 'Outra data' },
          ]}
          value={when}
          onChange={setWhen}
        />
        {when === 'outro' && <Field label="Data (dd/mm/aaaa)" value={otherDate} onChangeText={setOtherDate} keyboardType="numbers-and-punctuation" />}

        {sources.length > 0 && (
          <>
            <T variant="label">{kind === 'despesa' ? 'Pago com' : 'Recebido em'}</T>
            <Chips options={kind === 'receita' ? sources.filter((x) => x.value.startsWith('acc:')) : sources} value={source} onChange={setSource} />
          </>
        )}

        {isCard && card && kind === 'despesa' && (
          <>
            <T variant="label">Parcelas</T>
            <Chips options={[1, 2, 3, 4, 5, 6, 10, 12].map((n) => ({ value: n, label: n === 1 ? 'À vista' : `${n}x` }))} value={installments} onChange={setInstallments} />
            {date && (
              <T variant="small">
                {installments > 1 && amount > 0 ? `${installments}x de ${formatBRL(splitInstallments(amount, installments)[1])}, ` : ''}
                primeira parcela na fatura de {monthYearLabel(invoiceDueMonth(card, date))}.
              </T>
            )}
          </>
        )}

        <Button label="Salvar" onPress={save} disabled={!canSave} style={{ marginTop: S.sm }} />
        {!date && when === 'outro' ? <T variant="small" color={C.coral}>Data inválida. Use o formato dd/mm/aaaa.</T> : null}
      </Card>

      {savedMsg ? (
        <Card variant="inner">
          <T color={C.mint}>{savedMsg}</T>
        </Card>
      ) : null}

      <Button label="Ver extrato completo" variant="ghost" icon="list" onPress={() => router.push('/extrato')} />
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
