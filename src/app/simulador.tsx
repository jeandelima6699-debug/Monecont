import { useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { View } from 'react-native';

import { formatBRL, monthLabel, projectTimeline, simulatePurchase, type FinanceState } from '@/core';
import { useToday } from '@/store/derived';
import { useFinance } from '@/store/useFinance';
import { BalanceBars } from '@/ui/charts';
import { Card, Chips, Empty, MoneyField, Pill, Screen, Spread, T, type IconName } from '@/ui/components';
import { C, S } from '@/ui/theme';

export default function Simulador() {
  const params = useLocalSearchParams<{ cardId?: string }>();
  const s = useFinance();
  const todayISO = useToday();
  const [cardId, setCardId] = useState(params.cardId ?? s.cards[0]?.id);
  const [total, setTotal] = useState(300000);
  const card = s.cards.find((c) => c.id === cardId);
  const [selected, setSelected] = useState(1);

  const baseNegative = useMemo(
    () => new Set(projectTimeline(s as FinanceState, todayISO.slice(0, 7)).filter((m) => m.balance < 0).map((m) => m.month)),
    [s, todayISO],
  );
  const options = useMemo(
    () =>
      card && total > 0
        ? simulatePurchase(s as FinanceState, { card, total, purchaseDate: todayISO, current: todayISO.slice(0, 7) }).map((o) => ({
            ...o,
            // Meses que só ficam negativos por causa da compra.
            newNegative: o.negativeMonths.filter((m) => !baseNegative.has(m)),
          }))
        : [],
    [s, card, total, todayISO, baseNegative],
  );

  if (!s.cards.length) {
    return (
      <Screen title="Posso comprar?" back>
        <Empty icon="card" title="Cadastre um cartão" body="O simulador usa o fechamento e o vencimento do cartão para saber em que meses cada parcela cai." />
      </Screen>
    );
  }

  const best = [...options].sort((a, b) => a.newNegative.length - b.newNegative.length || b.minBalance - a.minBalance)[0];
  const safe = options.filter((o) => o.newNegative.length === 0).sort((a, b) => a.installments - b.installments)[0];
  const baseList = [...baseNegative].map((m) => monthLabel(m, true));
  const sel = options.find((o) => o.installments === selected) ?? options[0];

  return (
    <Screen title="Posso comprar?" subtitle="Simulador de compra" back>
      <Card>
        <MoneyField label="Valor da compra" value={total} onChange={setTotal} big />
        <T variant="label">No cartão</T>
        <Chips options={s.cards.map((c) => ({ value: c.id, label: c.name, icon: 'card' as IconName }))} value={cardId} onChange={setCardId} />
      </Card>

      {options.length > 0 && (
        <>
          <Card variant="insight">
            <Pill tone="gold" icon="sparkles">Consultor</Pill>
            <T variant="bodyStrong">
              {safe
                ? safe.installments === 1
                  ? 'Dá para pagar à vista sem deixar nenhum mês negativo por causa da compra.'
                  : `A opção mais curta que não cria mês negativo é ${safe.installments}x de ${formatBRL(safe.installmentAmount)}.`
                : `Toda opção deixa algum mês no vermelho. A menos apertada é ${best.installments === 1 ? 'à vista' : `${best.installments}x`}; considere juntar parte do valor antes.`}
            </T>
            {baseList.length > 0 && (
              <T variant="small" color={C.coral}>
                Sem a compra, {baseList.join(' e ')} já {baseList.length === 1 ? 'fecha' : 'fecham'} no vermelho. Resolva isso primeiro na linha do tempo.
              </T>
            )}
            <T variant="small">Parcelar sem juros não é desconto: compromete sua renda dos próximos meses. Prefira o menor número de parcelas que caiba.</T>
          </Card>

          <View style={{ gap: S.sm }}>
            {options.map((o) => (
              <Card key={o.installments} variant="inner" onPress={() => setSelected(o.installments)} style={selected === o.installments ? { borderWidth: 1, borderColor: C.gold } : { borderWidth: 1, borderColor: 'transparent' }}>
                <Spread>
                  <T variant="bodyStrong">{o.installments === 1 ? 'À vista' : `${o.installments}x de ${formatBRL(o.installmentAmount)}`}</T>
                  {o.newNegative.length ? (
                    <Pill tone="coral">{`+${o.newNegative.length} mês(es) no vermelho`}</Pill>
                  ) : (
                    <Pill tone="mint">cabe</Pill>
                  )}
                </Spread>
                <T variant="small">
                  Mês mais apertado: {formatBRL(o.minBalance)}
                  {o.newNegative.length ? ` · ${o.newNegative.map((m) => monthLabel(m)).join(', ')}` : ''}
                </T>
              </Card>
            ))}
          </View>

          {sel && (
            <Card>
              <T variant="small">Sobra prevista com {sel.installments === 1 ? 'a compra à vista' : `${sel.installments}x`}</T>
              <BalanceBars data={sel.timeline} />
            </Card>
          )}
        </>
      )}
    </Screen>
  );
}
