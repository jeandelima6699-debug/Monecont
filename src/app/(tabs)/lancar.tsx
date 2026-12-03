import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Ionicons } from '@expo/vector-icons';
import { Pressable, View } from 'react-native';

import { addDays, balanceSince, categorize, dayOf, formatBRL, formatDateBR, invoiceDueMonth, isBeforeBalance, matchRecurrence, monthYearLabel, splitInstallments, type ID } from '@/core';
import { useToday } from '@/store/derived';
import { useFinance } from '@/store/useFinance';
import { Button, Card, Chips, Field, MoneyField, Row, Screen, T, tap, type IconName } from '@/ui/components';
import { fireConfetti } from '@/ui/confetti';
import { C, S, tint } from '@/ui/theme';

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
  const [repeat, setRepeat] = useState(false);
  const [savedMsg, setSavedMsg] = useState('');
  const [formKey, setFormKey] = useState(0);
  const [more, setMore] = useState(false);
  const [allCats, setAllCats] = useState(false);
  const [alreadyInBalance, setAlreadyInBalance] = useState(true);

  // Ordem calculada ao abrir a tela: a grade não pula de lugar logo depois de salvar.
  const [usage] = useState(() => {
    const m = new Map<ID, number>();
    for (const t of s.transactions) m.set(t.categoryId, (m.get(t.categoryId) ?? 0) + 1);
    return m;
  });
  // As mais usadas primeiro: quem lança todo dia acha a categoria sem procurar.
  const cats = s.categories
    .filter((c) => (kind === 'receita' ? c.group === 'renda' : c.group === 'essencial' || c.group === 'estilo'))
    .map((c, i) => ({ c, i }))
    .sort((a, b) => (usage.get(b.c.id) ?? 0) - (usage.get(a.c.id) ?? 0) || a.i - b.i)
    .map((x) => x.c);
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
  const parcelado = isCard && kind === 'despesa' && installments > 1;
  // Compra no cartão com data de uma fatura que já fechou: quase sempre é engano de data.
  const openInvoice = card ? invoiceDueMonth(card, todayISO) : undefined;
  const closedInvoice = !!(card && date && kind === 'despesa' && openInvoice && invoiceDueMonth(card, date) < openInvoice);
  const signed = kind === 'despesa' ? -amount : amount;
  // Data antes do dia em que o saldo da conta foi informado: o dinheiro pode já estar nesse saldo.
  const accountId = isCard ? undefined : source.slice(4);
  const beforeBalance = !!date && isBeforeBalance(s, accountId, date);
  const accountName = s.accounts.find((a) => a.id === accountId)?.name ?? 'conta';
  const sinceLabel = accountId ? formatDateBR(balanceSince(s, accountId) ?? todayISO).slice(0, 5) : '';
  const existingFixed = description.trim().length > 2 ? matchRecurrence({ description, amount: signed || (kind === 'despesa' ? -1 : 1) }, s.recurrences) : undefined;

  const save = () => {
    if (!canSave || !date || !effectiveCategory) return;
    const repeating = repeat && !parcelado;
    s.addTransaction({
      date,
      description: description.trim() || s.categories.find((c) => c.id === effectiveCategory)?.name || 'Lançamento',
      amount: signed,
      repeatMonthly: repeating,
      categoryId: effectiveCategory,
      accountId: isCard ? undefined : source.slice(4),
      cardId: isCard ? source.slice(5) : undefined,
      installments: isCard && kind === 'despesa' ? installments : 1,
      inOpeningBalance: beforeBalance && alreadyInBalance,
    });
    // Entrou dinheiro: confete verde (já vibra junto). Nos outros casos, um toque de sucesso.
    if (kind === 'receita' && !(beforeBalance && alreadyInBalance)) fireConfetti();
    else tap('success');
    const whenLabel = date === todayISO ? 'hoje' : `em ${formatDateBR(date).slice(0, 5)}`;
    setSavedMsg(
      installments > 1 && isCard
        ? `Parcelado em ${installments}x de ${formatBRL(splitInstallments(amount, installments)[1])}. Já está na sua linha do tempo.`
        : repeating && !existingFixed
          ? `${kind === 'despesa' ? 'Despesa fixa' : 'Receita fixa'} de ${formatBRL(amount)} criada: entra todo dia ${dayOf(date)} na sua linha do tempo.`
          : `${kind === 'despesa' ? 'Despesa' : 'Receita'} de ${formatBRL(amount)} lançada ${whenLabel}.${beforeBalance && alreadyInBalance ? ` O saldo do ${accountName} não mudou: ela já estava no saldo informado.` : ''}`,
    );
    setAmount(0);
    setDescription('');
    setCategoryId(undefined);
    setTouchedCategory(false);
    setInstallments(1);
    setRepeat(false);
    setMore(false);
    setAlreadyInBalance(true);
    setFormKey((k) => k + 1);
  };

  const shown = allCats ? cats : cats.slice(0, 8);

  return (
    <Screen title="Lançar" subtitle="Valor, categoria, pronto">
      {savedMsg ? (
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: S.sm, padding: S.md, borderRadius: 16, backgroundColor: tint.mint, borderWidth: 1, borderColor: C.mint + '55' }}>
          <Ionicons name="checkmark-circle" size={20} color={C.mint} />
          <View style={{ flex: 1, gap: 4 }}>
            <T color={C.text}>{savedMsg}</T>
            <T variant="small" color={C.mint} onPress={() => router.push('/extrato')}>
              Ver no extrato →
            </T>
          </View>
        </View>
      ) : null}
      <Card key={formKey}>
        <Chips
          options={[
            { value: 'despesa', label: 'Gastei', icon: 'arrow-down' },
            { value: 'receita', label: 'Recebi', icon: 'arrow-up' },
          ]}
          value={kind}
          onChange={(k) => {
            setKind(k);
            setRepeat(false);
            if (k === 'receita' && source.startsWith('card:') && s.accounts[0]) setSource(`acc:${s.accounts[0].id}`);
            setCategoryId(undefined);
            setTouchedCategory(false);
            setAllCats(false);
          }}
        />
        <MoneyField label="Quanto" value={amount} onChange={setAmount} big />

        <T variant="label">{`Categoria${guess && !touchedCategory && effectiveCategory === guess.categoryId ? ' · sugerida' : ''}`}</T>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {shown.map((c) => {
            const on = effectiveCategory === c.id;
            return (
              <Pressable
                key={c.id}
                onPress={() => {
                  tap();
                  setCategoryId(c.id);
                  setTouchedCategory(true);
                }}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
                accessibilityLabel={c.name}
                style={({ pressed }) => [
                  {
                    width: '23%',
                    flexGrow: 1,
                    minWidth: 70,
                    alignItems: 'center',
                    gap: 6,
                    paddingVertical: 12,
                    paddingHorizontal: 4,
                    borderRadius: 16,
                    borderWidth: 1.5,
                    borderColor: on ? c.color : C.line,
                    backgroundColor: on ? c.color + '26' : C.surface2,
                  },
                  pressed && { opacity: 0.7 },
                ]}>
                <View style={{ width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: c.color + (on ? '' : '26') }}>
                  <Ionicons name={c.icon as IconName} size={19} color={on ? C.bg : c.color} />
                </View>
                <T variant="small" color={on ? C.text : C.muted} numberOfLines={2} style={{ textAlign: 'center', fontSize: 11.5, lineHeight: 14, minHeight: 28 }}>
                  {c.name}
                </T>
              </Pressable>
            );
          })}
        </View>
        {cats.length > 8 && (
          <T variant="small" color={C.gold} style={{ textAlign: 'center' }} onPress={() => setAllCats(!allCats)}>
            {allCats ? 'Mostrar menos' : `Ver todas as categorias (${cats.length})`}
          </T>
        )}

        <Field label="O que foi (opcional)" value={description} onChangeText={setDescription} placeholder={kind === 'despesa' ? 'Ex.: almoço, Uber, farmácia' : 'Ex.: salário, freela'} />

        <Chips
          options={[
            { value: 'hoje', label: 'Hoje' },
            { value: 'ontem', label: `Ontem · ${formatDateBR(addDays(todayISO, -1)).slice(0, 5)}` },
            { value: 'outro', label: 'Outra data', icon: 'calendar' },
          ]}
          value={when}
          onChange={setWhen}
        />
        {when === 'outro' && <Field label="Data (dd/mm/aaaa)" value={otherDate} onChangeText={setOtherDate} keyboardType="numbers-and-punctuation" />}
        {date && date > todayISO ? (
          <T variant="small" color={C.amber}>{`Data no futuro (${formatDateBR(date)}). Se ainda não aconteceu, prefira cadastrar em Contas a pagar.`}</T>
        ) : null}

        {sources.length > 1 && (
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

        {beforeBalance ? (
          <View style={{ gap: S.sm, padding: S.md, borderRadius: 14, backgroundColor: tint.amber }}>
            <Row style={{ alignItems: 'flex-start' }}>
              <Ionicons name="alert-circle" size={18} color={C.amber} />
              <T variant="small" color={C.text} style={{ flex: 1 }}>
                {`Esta data é antes de ${sinceLabel}, dia em que você informou o saldo do ${accountName}. Se esse dinheiro já tinha ${kind === 'despesa' ? 'saído' : 'entrado'} da conta, o saldo informado já conta com ele.`}
              </T>
            </Row>
            <Chips
              options={[
                { value: 'sim', label: 'Já estava no saldo' },
                { value: 'nao', label: kind === 'despesa' ? 'Descontar do saldo' : 'Somar ao saldo' },
              ]}
              value={alreadyInBalance ? 'sim' : 'nao'}
              onChange={(v) => setAlreadyInBalance(v === 'sim')}
            />
          </View>
        ) : null}

        {closedInvoice && card ? (
          <View style={{ flexDirection: 'row', gap: S.sm, padding: S.md, borderRadius: 14, backgroundColor: tint.amber }}>
            <Ionicons name="alert-circle" size={18} color={C.amber} />
            <T variant="small" color={C.text} style={{ flex: 1 }}>
              {`Esta data cai na fatura de ${monthYearLabel(invoiceDueMonth(card, date!))}, que já fechou. A fatura aberta (${monthYearLabel(openInvoice!)}) tem as compras feitas depois do dia ${card.closingDay}.`}
            </T>
          </View>
        ) : null}

        <Pressable onPress={() => setMore(!more)} accessibilityRole="button" accessibilityState={{ expanded: more }} hitSlop={6}>
          <Row style={{ paddingVertical: 4 }}>
            <Ionicons name={more ? 'chevron-up' : 'options-outline'} size={16} color={C.gold} />
            <T variant="small" color={C.gold} style={{ flex: 1 }}>
              {more ? 'Menos opções' : 'Mais opções'}
            </T>
            {!more && (
              <T variant="small" numberOfLines={1}>
                {repeat ? 'repete todo mês' : ''}
              </T>
            )}
          </Row>
        </Pressable>

        {more && (
          <View style={{ gap: S.sm }}>
            {!parcelado &&
              (existingFixed ? (
                <T variant="small" color={C.mint}>
                  Já é {existingFixed.kind === 'receita' ? 'receita' : 'despesa'} fixa (“{existingFixed.name}”, todo dia {existingFixed.dayOfMonth}). Este lançamento entra como o pagamento do mês.
                </T>
              ) : (
                <>
                  <Chips
                    options={[
                      { value: 'uma', label: 'Só desta vez' },
                      { value: 'mensal', label: 'Repete todo mês', icon: 'repeat' },
                    ]}
                    value={repeat ? 'mensal' : 'uma'}
                    onChange={(v) => setRepeat(v === 'mensal')}
                  />
                  {repeat && date && (
                    <T variant="small">
                      {kind === 'receita'
                        ? `Vira receita fixa: o app conta com ela todo dia ${dayOf(date)}.`
                        : `Vira despesa fixa: entra todo dia ${dayOf(date)} nas contas a pagar, com lembrete.`}{' '}
                      Dá para mudar em Fixas.
                    </T>
                  )}
                </>
              ))}
          </View>
        )}

        <Button label={amount > 0 ? `Salvar ${formatBRL(amount)}` : 'Salvar'} icon="checkmark" onPress={save} disabled={!canSave} style={{ marginTop: S.xs }} />
        {!date && when === 'outro' ? <T variant="small" color={C.coral}>Data inválida. Use o formato dd/mm/aaaa.</T> : null}
      </Card>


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
