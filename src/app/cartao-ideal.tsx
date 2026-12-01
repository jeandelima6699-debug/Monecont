import { Ionicons } from '@expo/vector-icons';
import { useMemo, useState } from 'react';
import { View } from 'react-native';

import { averageCardSpend, CATALOG_CHECKED_AT, expectedIncome, formatBRL, formatDateBR, rankCards, type CardScore, type FinanceState } from '@/core';
import { useToday } from '@/store/derived';
import { useFinance } from '@/store/useFinance';
import { Card, Chips, IconBadge, MoneyField, Pill, Row, Screen, Spread, T } from '@/ui/components';
import { alpha, C, S, tint } from '@/ui/theme';

const INTL = [
  { value: 0, label: 'Nada' },
  { value: 0.1, label: '10%' },
  { value: 0.25, label: '25%' },
  { value: 0.5, label: 'Metade' },
];
const TRAVELS = [
  { value: 0, label: 'Não viajo' },
  { value: 2, label: '1–2' },
  { value: 4, label: '3–5' },
  { value: 8, label: '6 ou mais' },
];
// Cada faixa vale pelo seu piso: na dúvida, o app não indica cartão que a pessoa não consegue.
const INCOME = [
  { value: 0, label: 'Até R$ 10 mil' },
  { value: 1000000, label: 'R$ 10 a 15 mil' },
  { value: 1500000, label: 'R$ 15 a 30 mil' },
  { value: 3000000, label: 'R$ 30 a 50 mil' },
  { value: 5000000, label: 'Mais de R$ 50 mil' },
];
const INVESTED = [
  { value: 0, label: 'Até R$ 30 mil' },
  { value: 3000000, label: 'R$ 30 a 150 mil' },
  { value: 15000000, label: 'R$ 150 a 500 mil' },
  { value: 50000000, label: 'R$ 500 mil a 1 mi' },
  { value: 100000000, label: 'R$ 1 a 5 mi' },
  { value: 500000000, label: 'Mais de R$ 5 mi' },
];

/** Faixa de renda (piso) a partir da renda mensal cadastrada. */
const incomeBand = (income: number) => INCOME.reduce((band, o) => (income >= o.value ? o.value : band), 0);

const fmtInt = (n: number) => Math.round(n).toLocaleString('pt-BR');

export default function CartaoIdeal() {
  const s = useFinance();
  const todayISO = useToday();
  const avg = useMemo(() => averageCardSpend(s, todayISO), [s, todayISO]);
  const [spend, setSpend] = useState(avg > 0 ? Math.round(avg / 10000) * 10000 || avg : 1000000);
  const [intl, setIntl] = useState(0.1);
  const [travels, setTravels] = useState(2);
  const [lounge, setLounge] = useState<'sim' | 'nao'>('sim');
  const [invested, setInvested] = useState(0);
  const [income, setIncome] = useState(() => incomeBand(expectedIncome(s as FinanceState, todayISO.slice(0, 7))));

  const ranked = useMemo(
    () => rankCards({ monthlySpend: spend, intlShare: intl, travelsPerYear: travels, wantsLounge: lounge === 'sim', invested, income }),
    [spend, intl, travels, lounge, invested, income],
  );
  const top = ranked.slice(0, 3);
  const worthIt = top.length > 0 && top[0].net >= 0;

  return (
    <Screen title="Cartão ideal" back right={<Pill tone="gold" icon="diamond">Pro</Pill>}>
      <T variant="muted">
        Comparamos os cartões premium que você consegue pedir hoje ({ranked.length}) pelo que eles devolvem para o seu jeito de gastar: pontos, salas VIP e anuidade. As contas são fixas e conferíveis.
      </T>

      <Card style={{ gap: S.md }}>
        <MoneyField label="Quanto você passa no cartão por mês" value={spend} onChange={setSpend} />
        {avg > 0 ? (
          <T variant="small">Pelos seus lançamentos dos últimos 3 meses: {formatBRL(avg)} por mês.</T>
        ) : (
          <T variant="small">Lance as compras no cartão e o app passa a sugerir esse valor sozinho.</T>
        )}
        <View style={{ gap: 6 }}>
          <T variant="label">Quanto é em dólar ou no exterior?</T>
          <Chips options={INTL} value={intl} onChange={setIntl} />
        </View>
        <View style={{ gap: 6 }}>
          <T variant="label">Viagens de avião por ano</T>
          <Chips options={TRAVELS} value={travels} onChange={setTravels} />
        </View>
        <View style={{ gap: 6 }}>
          <T variant="label">Sala VIP importa para você?</T>
          <Chips
            options={[
              { value: 'sim', label: 'Sim', icon: 'cafe' },
              { value: 'nao', label: 'Tanto faz' },
            ]}
            value={lounge}
            onChange={setLounge}
          />
        </View>
        <View style={{ gap: 6 }}>
          <T variant="label">Sua renda por mês</T>
          <Chips options={INCOME} value={income} onChange={setIncome} />
        </View>
        <View style={{ gap: 6 }}>
          <T variant="label">Quanto você tem investido?</T>
          <Chips options={INVESTED} value={invested} onChange={setInvested} />
          <T variant="small">Cada banco pede renda, investimento nele ou um gasto mínimo, e só mostramos os cartões que você consegue pedir. Quando o requisito é investimento, o dinheiro precisa estar naquele banco.</T>
        </View>
      </Card>

      {!worthIt ? (
        <Card style={{ gap: 6, borderWidth: 1, borderColor: alpha(C.blue, 0.5) }}>
          <Row gap={6}>
            <Ionicons name="bulb" size={18} color={C.blue} />
            <T variant="bodyStrong" color={C.blue}>Hoje, cartão premium não se paga</T>
          </Row>
          <T variant="small">
            Com a sua renda e o seu gasto atuais, a anuidade come o que os pontos devolvem. Um cartão sem anuidade com cashback ou pontos simples rende mais. Quando a renda ou o gasto subir, volte aqui.
          </T>
        </Card>
      ) : null}

      {!worthIt && top.length ? <T variant="label">Se mesmo assim quiser um premium</T> : null}
      {top.map((r, i) => (
        <Result key={r.card.id} r={r} rank={i + 1} best={worthIt && i === 0} />
      ))}

      <Card variant="inner" style={{ gap: 6 }}>
        <Row gap={S.sm}>
          <Ionicons name="information-circle" size={16} color={C.blue} />
          <T variant="small" color={C.blue}>Como calculamos</T>
        </Row>
        <T variant="small">
          Pontos por dólar gasto (dólar a R$ 5,57), milheiro a R$ 18, visita à sala VIP valendo R$ 100, menos a anuidade que sobra depois da isenção. Dados conferidos em {formatDateBR(CATALOG_CHECKED_AT)}. Regras de cartão mudam: confirme no banco antes de pedir.
        </T>
        <T variant="small">É uma comparação educativa, não uma oferta. O Monecont não recebe nada dos bancos.</T>
      </Card>
    </Screen>
  );
}

function Result({ r, rank, best }: { r: CardScore; rank: number; best: boolean }) {
  const positive = r.net >= 0;
  return (
    <Card style={[{ gap: S.sm }, best && { borderWidth: 1, borderColor: C.gold }]}>
      {best ? (
        <View style={{ alignSelf: 'flex-start' }}>
          <Pill tone="gold" icon="star">Melhor para você</Pill>
        </View>
      ) : null}
      <Spread>
        <Row gap={S.sm} style={{ flex: 1 }}>
          <View style={{ width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: best ? C.gold : C.surface2 }}>
            <T variant="bodyStrong" color={best ? C.goldInk : C.muted}>{rank}</T>
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <T variant="bodyStrong" numberOfLines={2}>{r.card.name}</T>
            <T variant="small" numberOfLines={1}>{r.card.bank} · {r.card.network}</T>
          </View>
        </Row>
      </Spread>

      <View style={{ padding: S.sm, borderRadius: 12, backgroundColor: positive ? tint.mint : tint.coral }}>
        <T variant="small" color={positive ? C.mint : C.coral}>{positive ? 'Volta para você por ano' : 'Custa por ano, já descontado o que devolve'}</T>
        <T variant="money" color={positive ? C.mint : C.coral} style={{ fontSize: 22, fontWeight: '700' }}>{formatBRL(Math.abs(r.net))}</T>
      </View>

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.sm }}>
        <Stat icon="airplane" label="Pontos/ano" value={fmtInt(r.pointsYear)} sub={`≈ ${formatBRL(r.pointsValue)}`} color={C.blue} />
        <Stat icon="cafe" label="Sala VIP" value={r.loungeVisits ? `${r.loungeVisits} visitas` : '—'} sub={r.loungeVisits ? `≈ ${formatBRL(r.loungeValue)}` : 'não entra'} color={C.mint} />
        <Stat icon="card" label="Anuidade" value={r.feePaid ? formatBRL(r.feePaid) : 'Isenta'} sub={r.feeNote} color={r.feePaid ? C.amber : C.mint} />
      </View>

      {r.reasons.map((reason) => (
        <Row key={reason} gap={6} style={{ alignItems: 'flex-start' }}>
          <Ionicons name="checkmark-circle" size={14} color={C.gold} style={{ marginTop: 2 }} />
          <T variant="small" style={{ flex: 1 }}>{reason}</T>
        </Row>
      ))}
      <T variant="small" color={C.faint}>Programa de pontos: {r.card.program}{r.card.notes ? ` · ${r.card.notes}` : ''}</T>
    </Card>
  );
}

function Stat({ icon, label, value, sub, color }: { icon: 'airplane' | 'cafe' | 'card'; label: string; value: string; sub: string; color: string }) {
  return (
    <View style={{ flex: 1, minWidth: 96, padding: S.sm, borderRadius: 12, backgroundColor: alpha(color, 0.08), gap: 2 }}>
      <Row gap={4}>
        <IconBadge icon={icon} color={color} size={20} />
        <T variant="small" style={{ fontSize: 11 }}>{label}</T>
      </Row>
      <T variant="bodyStrong" numberOfLines={1}>{value}</T>
      <T variant="small" numberOfLines={3} style={{ fontSize: 11 }}>{sub}</T>
    </View>
  );
}
