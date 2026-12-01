import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { View } from 'react-native';

import { FEATURE_GROUPS, FEATURES, formatBRL, FOUNDER_PRICE, FOUNDER_SPOTS, proPricing, type Billing, type FeatureGroup } from '@/core';
import { Button, Card, Chips, IconBadge, Pill, Row, Screen, Spread, T, type IconName } from '@/ui/components';
import { C, S, tint } from '@/ui/theme';

const FREE = FEATURES.filter((f) => f.plan === 'gratis');
const PRO_GROUPS = (['cartoes', 'consultor', 'rendimento', 'automacao', 'familia'] as FeatureGroup[]).map((g) => ({
  group: g,
  items: FEATURES.filter((f) => f.plan === 'pro' && f.group === g),
}));

export default function Planos() {
  const [billing, setBilling] = useState<Billing>('anual');
  const price = proPricing(billing);
  const annual = proPricing('anual');

  return (
    <Screen title="Planos" back>
      <T variant="muted">O essencial é grátis de verdade, para sempre. O Pro é para quem quer um consultor trabalhando junto todo dia.</T>

      <Card style={{ gap: S.md, borderWidth: 1, borderColor: C.gold }}>
        <Spread>
          <Row gap={S.sm}>
            <IconBadge icon="diamond" color={C.gold} size={32} />
            <T variant="h2" color={C.gold}>Pro</T>
          </Row>
          <Pill tone="gold">Em breve</Pill>
        </Spread>

        <Chips
          options={[
            { value: 'mensal', label: 'Mensal' },
            { value: 'anual', label: `Anual · ${Math.round(annual.savingsPct * 100)}% off` },
          ]}
          value={billing}
          onChange={setBilling}
        />

        <View style={{ gap: 2 }}>
          <Row gap={4} style={{ alignItems: 'baseline' }}>
            <T variant="title">{formatBRL(price.perMonth)}</T>
            <T variant="small">por mês</T>
          </Row>
          <T variant="small" color={billing === 'anual' ? C.mint : C.muted}>
            {billing === 'anual'
              ? `${formatBRL(price.charged)} cobrados uma vez por ano. Você economiza ${formatBRL(price.yearlySavings)} no ano.`
              : 'Cobrado todo mês no cartão. Cancele quando quiser, sem multa.'}
          </T>
        </View>

        <View style={{ padding: S.sm, borderRadius: 12, backgroundColor: tint.gold, gap: 2 }}>
          <Row gap={6}>
            <Ionicons name="ribbon" size={14} color={C.gold} />
            <T variant="bodyStrong" color={C.gold}>Preço de fundador</T>
          </Row>
          <T variant="small">
            Os {FOUNDER_SPOTS} primeiros assinantes pagam {formatBRL(FOUNDER_PRICE.mensal)} por mês (ou {formatBRL(FOUNDER_PRICE.anual)} por ano) enquanto a assinatura estiver ativa.
          </T>
        </View>

        <Button label="Assinar o Pro · em breve" icon="lock-closed" disabled onPress={() => {}} />
        <T variant="small">Nada é cobrado agora. Quando o Pro abrir, ele aparece aqui e você escolhe.</T>
      </Card>

      <T variant="label">O que o Pro libera, além do Grátis</T>
      {PRO_GROUPS.map(({ group, items }) => (
        <Card key={group} style={{ gap: S.md }}>
          <T variant="h3">{FEATURE_GROUPS[group]}</T>
          {items.map((f) => (
            <Row key={f.id} gap={S.md} style={{ alignItems: 'flex-start' }}>
              <IconBadge icon={f.icon as IconName} color={C.gold} size={30} />
              <View style={{ flex: 1, gap: 2 }}>
                <T variant="bodyStrong">{f.title}</T>
                <T variant="small">{f.body}</T>
              </View>
            </Row>
          ))}
        </Card>
      ))}

      <Card style={{ gap: S.md }}>
        <Spread>
          <T variant="h2">Grátis</T>
          <Pill tone="mint">Seu plano</Pill>
        </Spread>
        <Row gap={4} style={{ alignItems: 'baseline' }}>
          <T variant="title">R$ 0</T>
          <T variant="small">para sempre</T>
        </Row>
        <View style={{ gap: S.sm }}>
          {FREE.map((f) => (
            <Row key={f.id} gap={S.sm} style={{ alignItems: 'flex-start' }}>
              <Ionicons name="checkmark-circle" size={18} color={C.mint} style={{ marginTop: 1 }} />
              <T style={{ flex: 1 }}>{f.title}</T>
            </Row>
          ))}
        </View>
      </Card>

      <T variant="small" style={{ textAlign: 'center' }}>
        O Monecont ajuda a planejar (quanto, quando, em que tipo de investimento). Ele não indica investimento específico.
      </T>
    </Screen>
  );
}
