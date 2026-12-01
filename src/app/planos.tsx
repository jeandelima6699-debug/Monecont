import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import {
  CHECKOUT_OPEN,
  FEATURE_GROUPS,
  FEATURES,
  formatBRL,
  FOUNDER_PRICE,
  FOUNDER_SPOTS,
  founderSpotsLeft,
  isProActive,
  proPricing,
  subscriptionSummary,
  type Billing,
  type FeatureGroup,
} from '@/core';
import { cancelSubscription, refreshBilling, startCheckout, useBilling } from '@/lib/billing';
import { useCloud } from '@/store/cloud';
import { Button, Card, Chips, IconBadge, Pill, Row, Screen, Spread, T, type IconName } from '@/ui/components';
import { C, S, tint } from '@/ui/theme';

const FREE = FEATURES.filter((f) => f.plan === 'gratis');
const PRO_GROUPS = (['cartoes', 'consultor', 'rendimento', 'automacao', 'familia'] as FeatureGroup[]).map((g) => ({
  group: g,
  items: FEATURES.filter((f) => f.plan === 'pro' && f.group === g),
}));

export default function Planos() {
  const params = useLocalSearchParams<{ retorno?: string }>();
  const signedIn = useCloud((c) => c.status === 'signedIn');
  const { sub, foundersTaken } = useBilling();
  const [billing, setBilling] = useState<Billing>('anual');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [now] = useState(() => new Date());

  // Lê a assinatura do servidor. Na volta do Mercado Pago, confere algumas vezes até o aviso chegar.
  useEffect(() => {
    if (!signedIn) return;
    void refreshBilling();
    if (!params.retorno) return;
    let tries = 0;
    const id = setInterval(() => {
      tries += 1;
      void refreshBilling();
      if (tries >= 8 || useBilling.getState().sub?.status === 'authorized') clearInterval(id);
    }, 3000);
    return () => clearInterval(id);
  }, [signedIn, params.retorno]);

  const pro = isProActive(sub, now);
  const spotsLeft = foundersTaken == null ? FOUNDER_SPOTS : founderSpotsLeft(foundersTaken);
  const founderOffer = spotsLeft > 0 || !!sub?.founder;
  const price = proPricing(billing, founderOffer);
  const regular = proPricing(billing);
  const annual = proPricing('anual', founderOffer);

  const subscribe = async () => {
    if (!signedIn) {
      router.push('/entrar');
      return;
    }
    setBusy(true);
    setError(null);
    const msg = await startCheckout(billing);
    setBusy(false);
    if (msg) setError(msg);
  };

  const cancel = async () => {
    setBusy(true);
    setError(null);
    const msg = await cancelSubscription();
    setBusy(false);
    setConfirmCancel(false);
    if (msg) setError(msg);
  };

  return (
    <Screen title="Planos" back>
      <T variant="muted">O essencial é grátis de verdade, para sempre. O Pro é para quem quer um consultor trabalhando junto todo dia.</T>

      {pro && sub ? (
        <Card style={{ gap: S.md, borderWidth: 1, borderColor: C.gold }}>
          <Spread>
            <Row gap={S.sm}>
              <IconBadge icon="diamond" color={C.gold} size={32} />
              <T variant="h2" color={C.gold}>Você é Pro</T>
            </Row>
            {sub.founder ? <Pill tone="gold" icon="ribbon">Fundador</Pill> : null}
          </Spread>
          <T>
            Plano {sub.plan} · {formatBRL(sub.amount)} {sub.plan === 'anual' ? 'por ano' : 'por mês'}
          </T>
          <T variant="small">{subscriptionSummary(sub, now)}</T>
          {sub.status === 'authorized' ? (
            confirmCancel ? (
              <View style={{ gap: S.sm }}>
                <T variant="small">
                  O Pro continua até o fim do período já pago.{sub.founder ? ' Se cancelar, você perde o preço de fundador.' : ''}
                </T>
                <Row gap={S.sm}>
                  <Button label="Cancelar assinatura" variant="danger" disabled={busy} onPress={cancel} style={{ flex: 1 }} />
                  <Button label="Manter" variant="ghost" onPress={() => setConfirmCancel(false)} style={{ flex: 1 }} />
                </Row>
              </View>
            ) : (
              <T variant="small" color={C.faint} onPress={() => setConfirmCancel(true)}>
                Cancelar assinatura
              </T>
            )
          ) : null}
          {error ? <T variant="small" color={C.coral}>{error}</T> : null}
        </Card>
      ) : (
        <Card style={{ gap: S.md, borderWidth: 1, borderColor: C.gold }}>
          <Spread>
            <Row gap={S.sm}>
              <IconBadge icon="diamond" color={C.gold} size={32} />
              <T variant="h2" color={C.gold}>Pro</T>
            </Row>
            {CHECKOUT_OPEN ? null : <Pill tone="gold">Em breve</Pill>}
          </Spread>

          {params.retorno && sub?.status === 'pending' ? (
            <View style={{ padding: S.sm, borderRadius: 12, backgroundColor: tint.blue }}>
              <T variant="small" color={C.blue}>Confirmando seu pagamento com o Mercado Pago. Isso leva alguns segundos.</T>
            </View>
          ) : null}

          <Chips
            options={[
              { value: 'mensal', label: 'Mensal' },
              { value: 'anual', label: `Anual · ${Math.round(annual.savingsPct * 100)}% off` },
            ]}
            value={billing}
            onChange={setBilling}
          />

          <View style={{ gap: 2 }}>
            <Row gap={6} style={{ alignItems: 'baseline' }}>
              <T variant="title">{formatBRL(price.perMonth)}</T>
              <T variant="small">por mês</T>
              {founderOffer ? (
                <T variant="small" color={C.faint} style={{ textDecorationLine: 'line-through' }}>
                  {formatBRL(regular.perMonth)}
                </T>
              ) : null}
            </Row>
            <T variant="small" color={billing === 'anual' ? C.mint : C.muted}>
              {billing === 'anual'
                ? `${formatBRL(price.charged)} cobrados uma vez por ano. Você economiza ${formatBRL(price.yearlySavings)} no ano.`
                : 'Cobrado todo mês no cartão. Cancele quando quiser, sem multa.'}
            </T>
          </View>

          {founderOffer ? (
            <View style={{ padding: S.sm, borderRadius: 12, backgroundColor: tint.gold, gap: 2 }}>
              <Row gap={6}>
                <Ionicons name="ribbon" size={14} color={C.gold} />
                <T variant="bodyStrong" color={C.gold}>
                  {foundersTaken != null ? `Preço de fundador · ${spotsLeft === 1 ? 'resta 1 vaga' : `restam ${spotsLeft} vagas`}` : 'Preço de fundador'}
                </T>
              </Row>
              <T variant="small">
                Os {FOUNDER_SPOTS} primeiros assinantes pagam {formatBRL(FOUNDER_PRICE.mensal)} por mês (ou {formatBRL(FOUNDER_PRICE.anual)} por ano) enquanto a assinatura estiver ativa.
              </T>
            </View>
          ) : null}

          {CHECKOUT_OPEN ? (
            <>
              <Button
                label={busy ? 'Abrindo o Mercado Pago…' : signedIn ? 'Assinar o Pro' : 'Entrar para assinar'}
                icon="diamond"
                disabled={busy}
                onPress={subscribe}
              />
              {error ? <T variant="small" color={C.coral}>{error}</T> : null}
              <T variant="small">Pagamento seguro pelo Mercado Pago. Você pode cancelar quando quiser, em 1 toque.</T>
            </>
          ) : (
            <>
              <Button label="Assinar o Pro · em breve" icon="lock-closed" disabled onPress={() => {}} />
              <T variant="small">Nada é cobrado agora. Quando o Pro abrir, ele aparece aqui e você escolhe.</T>
            </>
          )}
        </Card>
      )}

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
          {pro ? null : <Pill tone="mint">Seu plano</Pill>}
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
