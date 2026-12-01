import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { compareReserve, emergencyTarget, FALLBACK_RATES, formatBRL, formatDateBR, type FinanceState, type Rates, type ReserveWhere } from '@/core';
import { loadRates } from '@/lib/rates';
import { useToday } from '@/store/derived';
import { useFinance } from '@/store/useFinance';
import { Bar, Button, Card, Chips, IconBadge, MoneyField, Pill, Row, Screen, Spread, T } from '@/ui/components';
import { alpha, C, S, tint } from '@/ui/theme';

const WHERE: { value: ReserveWhere; label: string }[] = [
  { value: 'conta', label: 'Parado na conta' },
  { value: 'poupanca', label: 'Poupança' },
  { value: 'cdi', label: 'Pós-fixado (CDI)' },
  { value: 'isento', label: 'LCI/LCA' },
];
const PCT: Record<'cdi' | 'isento', { value: number; label: string }[]> = {
  cdi: [90, 100, 105, 110].map((v) => ({ value: v, label: `${v}% do CDI` })),
  isento: [85, 90, 95, 100].map((v) => ({ value: v, label: `${v}% do CDI` })),
};

const pct = (x: number) => `${(x * 100).toFixed(2).replace('.', ',')}%`;
const num = (x: number) => x.toFixed(2).replace('.', ',');

export default function ReservaCdi() {
  const s = useFinance();
  const todayISO = useToday();
  const goal = s.goals.find((g) => g.kind === 'reserva');
  const [rates, setRates] = useState<Rates>(FALLBACK_RATES);
  const [loading, setLoading] = useState(true);
  const [manual, setManual] = useState(goal ? goal.saved : 1000000);
  const amount = goal ? goal.saved : manual;
  const [where, setWhereState] = useState<ReserveWhere>(goal?.reserveWhere ?? 'poupanca');
  const [pctCdi, setPctState] = useState<number>(goal?.reservePctCdi ?? (where === 'isento' ? 90 : 100));

  useEffect(() => {
    let alive = true;
    void loadRates().then((r) => {
      if (!alive) return;
      setRates(r);
      setLoading(false);
    });
    return () => {
      alive = false;
    };
  }, []);

  const save = (w: ReserveWhere, p: number) => {
    if (goal) useFinance.getState().setReserveWhere(goal.id, w, w === 'cdi' || w === 'isento' ? p : undefined);
  };
  const setWhere = (w: ReserveWhere) => {
    const p = w === 'isento' ? 90 : 100;
    setWhereState(w);
    setPctState(p);
    save(w, p);
  };
  const setPct = (p: number) => {
    setPctState(p);
    save(where, p);
  };

  const c = compareReserve(amount, { where, pctCdi }, rates);
  const target = emergencyTarget(s as FinanceState, todayISO.slice(0, 7));
  const all = [c.current, ...c.options.filter((o) => o.where !== c.current.where)].sort((a, b) => b.netYear - a.netYear);
  const missing = Math.max(0, target - amount);

  return (
    <Screen title="Reserva x CDI" back right={<Pill tone="gold" icon="diamond">Pro</Pill>}>
      <T variant="muted">Quanto sua reserva rende onde está e quanto renderia em outros tipos de aplicação, com as taxas do Banco Central de hoje.</T>

      <Card style={{ gap: S.md }}>
        {goal ? (
          <Spread>
            <View>
              <T variant="small">Sua reserva ({goal.name})</T>
              <T variant="h2">{formatBRL(goal.saved)}</T>
            </View>
            <IconBadge icon="shield-checkmark" color={C.mint} size={36} />
          </Spread>
        ) : (
          <>
            <MoneyField label="Quanto você tem guardado" value={manual} onChange={setManual} />
            <T variant="small">
              Você ainda não tem uma meta de reserva.{' '}
              <T variant="small" color={C.gold} onPress={() => router.push('/meta-form')}>Criar a meta</T>
            </T>
          </>
        )}
        <View style={{ gap: 6 }}>
          <T variant="label">Onde ela está hoje?</T>
          <Chips options={WHERE} value={where} onChange={setWhere} />
        </View>
        {where === 'cdi' || where === 'isento' ? (
          <View style={{ gap: 6 }}>
            <T variant="label">Quanto rende</T>
            <Chips options={PCT[where]} value={pctCdi} onChange={setPct} />
          </View>
        ) : null}
      </Card>

      {c.missedYear > 0 ? (
        <Card style={{ gap: 6, borderWidth: 1, borderColor: alpha(C.amber, 0.5) }}>
          <T variant="small" color={C.amber}>Você está deixando na mesa</T>
          <Row gap={6} style={{ alignItems: 'baseline' }}>
            <T variant="money" color={C.amber} style={{ fontSize: 26, fontWeight: '700' }}>{formatBRL(c.missedYear)}</T>
            <T variant="small">por ano</T>
          </Row>
          <T variant="small">
            Hoje rende {formatBRL(c.current.gainMonth)} por mês. Em “{c.best.label}” renderia {formatBRL(c.best.gainMonth)}, com saque no dia seguinte.
          </T>
        </Card>
      ) : (
        <Card style={{ gap: 6, borderWidth: 1, borderColor: alpha(C.mint, 0.5) }}>
          <Row gap={6}>
            <Ionicons name="checkmark-circle" size={18} color={C.mint} />
            <T variant="bodyStrong" color={C.mint}>Sua reserva está num bom lugar</T>
          </Row>
          <T variant="small">Rende {formatBRL(c.current.gainMonth)} por mês, já sem imposto, e dá para sacar rápido.</T>
        </Card>
      )}

      <T variant="label">Comparando, em 1 ano (já sem IR)</T>
      <Card style={{ gap: S.md }}>
        {all.map((o) => {
          const isCurrent = o.where === c.current.where;
          const isBest = o.where === c.best.where && !isCurrent;
          const color = isCurrent ? C.blue : isBest ? C.mint : C.muted;
          const max = Math.max(...all.map((x) => x.gainYear), 1);
          return (
            <View key={o.where} style={{ gap: 4 }}>
              <Spread>
                <Row gap={6} style={{ flex: 1, flexWrap: 'wrap' }}>
                  <T variant="bodyStrong">{o.label}{o.pctCdi ? ` · ${o.pctCdi}% do CDI` : ''}</T>
                  {isCurrent ? <Pill tone="blue">Hoje</Pill> : null}
                  {isBest ? <Pill tone="mint">Melhor para reserva</Pill> : null}
                  {!o.liquid ? <Pill tone="amber">Carência</Pill> : null}
                </Row>
                <T variant="money" color={color}>{formatBRL(o.gainYear)}</T>
              </Spread>
              <Bar value={o.gainYear / max} color={color} height={6} />
              <T variant="small">{pct(o.netYear)} ao ano líquido. {o.note}</T>
            </View>
          );
        })}
      </Card>

      {target > 0 ? (
        <Card variant="inner" style={{ gap: 6 }}>
          <View>
            <T variant="bodyStrong">Reserva ideal: {formatBRL(target)}</T>
            <T variant="small">6 meses do seu custo de vida</T>
          </View>
          <Bar value={target ? amount / target : 0} color={C.mint} />
          <T variant="small">{missing > 0 ? `Faltam ${formatBRL(missing)}. Quanto mais perto, mais o rendimento ajuda.` : 'Reserva completa. O que sobrar pode ir para metas de longo prazo.'}</T>
        </Card>
      ) : null}

      <View style={{ padding: S.sm, borderRadius: 12, backgroundColor: tint.blue, gap: 4 }}>
        <T variant="small" color={C.blue}>
          {loading
            ? 'Buscando as taxas no Banco Central…'
            : `${rates.live ? 'Banco Central' : 'Sem conexão: taxas guardadas'} · CDI ${num(rates.cdiYear)}% a.a. · Selic ${num(rates.selicYear)}% a.a. · TR ${num(rates.trMonth)}% a.m. · ${formatDateBR(rates.date)}`}
        </T>
        <T variant="small">
          Comparação educativa por tipo de aplicação, com IR de 15% (mais de 2 anos). O Monecont não indica produto nem instituição.
        </T>
      </View>

      {goal ? null : <Button label="Criar minha meta de reserva" variant="ghost" icon="flag" onPress={() => router.push('/meta-form')} />}
    </Screen>
  );
}
