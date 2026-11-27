import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import type { Objective } from '@/core';
import { useFinance } from '@/store/useFinance';
import { Button, Card, Field, IconBadge, MoneyField, Row, Screen, Spread, T, type IconName } from '@/ui/components';
import { C, S } from '@/ui/theme';

const OBJECTIVES: { id: Objective; title: string; body: string; icon: IconName; color: string }[] = [
  { id: 'sair_dividas', title: 'Sair das dívidas', body: 'Parar de pagar juros e respirar de novo.', icon: 'unlink', color: C.coral },
  { id: 'reserva', title: 'Montar minha reserva', body: 'Ter dinheiro guardado para imprevistos.', icon: 'shield-checkmark', color: C.mint },
  { id: 'comprar', title: 'Comprar algo planejado', body: 'Carro, viagem, casa: à vista e sem aperto.', icon: 'bag-check', color: C.blue },
  { id: 'investir', title: 'Investir mais', body: 'Fazer o dinheiro trabalhar por mim.', icon: 'trending-up', color: C.gold },
  { id: 'controle', title: 'Ter controle', body: 'Saber para onde o dinheiro vai, sem susto.', icon: 'compass', color: C.purple },
];

export default function Onboarding() {
  const completeOnboarding = useFinance((s) => s.completeOnboarding);
  const loadDemo = useFinance((s) => s.loadDemo);
  const [step, setStep] = useState(0);
  const [name, setName] = useState('');
  const [objective, setObjective] = useState<Objective | null>(null);
  const [accountName, setAccountName] = useState('Conta corrente');
  const [balance, setBalance] = useState(0);
  const [hasCard, setHasCard] = useState(true);
  const [cardName, setCardName] = useState('');
  const [limit, setLimit] = useState(0);
  const [closing, setClosing] = useState('');
  const [due, setDue] = useState('');

  const finish = (next: '/importar' | '/') => {
    const closingDay = Math.min(31, Math.max(1, Number(closing) || 1));
    const dueDay = Math.min(31, Math.max(1, Number(due) || 10));
    completeOnboarding({
      name: name.trim(),
      objective: objective ?? 'controle',
      accounts: [{ name: accountName.trim() || 'Conta corrente', kind: 'corrente', initialBalance: balance }],
      cards: hasCard && cardName.trim() ? [{ name: cardName.trim(), limit, closingDay, dueDay, color: '#7C4DDB' }] : [],
    });
    router.replace(next);
  };

  if (step === 0) {
    return (
      <Screen>
        <View style={{ gap: S.xl, paddingTop: 40 }}>
          <T variant="title" style={{ fontSize: 40, letterSpacing: -1 }}>
            Mone<T variant="title" color={C.gold} style={{ fontSize: 40 }}>cont</T>
          </T>
          <T variant="h2" style={{ lineHeight: 28 }}>Seu consultor financeiro, com alma de jogo.</T>
          <T variant="muted">
            Em 5 minutos por semana você sabe para onde o dinheiro vai, como ele vai estar nos próximos meses e qual é o
            próximo passo.
          </T>
          <View style={{ gap: S.md }}>
            {[
              ['document-text', 'Suba o extrato e o app organiza tudo sozinho'],
              ['calendar', 'Veja os próximos 12 meses com suas parcelas'],
              ['sparkles', 'Receba um plano feito para o seu objetivo'],
            ].map(([icon, text]) => (
              <Row key={text} gap={S.md}>
                <IconBadge icon={icon as IconName} color={C.gold} />
                <T style={{ flex: 1 }}>{text}</T>
              </Row>
            ))}
          </View>
          <View style={{ gap: S.sm, marginTop: S.lg }}>
            <Button label="Começar" onPress={() => setStep(1)} />
            <Button
              label="Explorar com dados de exemplo"
              variant="ghost"
              onPress={() => {
                loadDemo();
                router.replace('/');
              }}
            />
          </View>
        </View>
      </Screen>
    );
  }

  const header = (
    <Spread>
      <T variant="small">Passo {step} de 3</T>
      <Pressable onPress={() => setStep(step - 1)} hitSlop={8}>
        <T variant="small" color={C.gold}>Voltar</T>
      </Pressable>
    </Spread>
  );

  if (step === 1) {
    return (
      <Screen>
        {header}
        <T variant="title">O que você quer que o dinheiro faça por você?</T>
        <T variant="muted">Tudo no app se ajusta a isso: conselhos, plano do mês e missões. Dá para mudar depois.</T>
        <Field label="Como quer ser chamado?" value={name} onChangeText={setName} placeholder="Seu nome" autoCapitalize="words" />
        <View style={{ gap: S.sm }}>
          {OBJECTIVES.map((o) => {
            const on = objective === o.id;
            return (
              <Card key={o.id} onPress={() => setObjective(o.id)} style={on ? { borderWidth: 1, borderColor: C.gold } : { borderWidth: 1, borderColor: 'transparent' }}>
                <Row gap={S.md}>
                  <IconBadge icon={o.icon} color={o.color} size={38} />
                  <View style={{ flex: 1 }}>
                    <T variant="bodyStrong">{o.title}</T>
                    <T variant="small">{o.body}</T>
                  </View>
                </Row>
              </Card>
            );
          })}
        </View>
        <Button label="Continuar" onPress={() => setStep(2)} disabled={!objective} />
      </Screen>
    );
  }

  if (step === 2) {
    return (
      <Screen>
        {header}
        <T variant="title">Onde seu dinheiro fica?</T>
        <T variant="muted">Comece com o principal. Você pode adicionar outras contas e cartões quando quiser.</T>
        <Card>
          <T variant="h3">Conta principal</T>
          <Field label="Nome" value={accountName} onChangeText={setAccountName} />
          <MoneyField label="Saldo de hoje" value={balance} onChange={setBalance} />
        </Card>
        <Card>
          <Spread>
            <T variant="h3">Cartão de crédito</T>
            <Pressable onPress={() => setHasCard(!hasCard)} hitSlop={8}>
              <T variant="small" color={C.gold}>{hasCard ? 'Não tenho cartão' : 'Adicionar cartão'}</T>
            </Pressable>
          </Spread>
          {hasCard ? (
            <>
              <Field label="Nome do cartão" value={cardName} onChangeText={setCardName} placeholder="Ex.: Nubank" />
              <MoneyField label="Limite" value={limit} onChange={setLimit} />
              <Row gap={S.md}>
                <View style={{ flex: 1 }}>
                  <Field label="Dia que fecha" value={closing} onChangeText={setClosing} keyboardType="number-pad" placeholder="28" maxLength={2} />
                </View>
                <View style={{ flex: 1 }}>
                  <Field label="Dia que vence" value={due} onChangeText={setDue} keyboardType="number-pad" placeholder="5" maxLength={2} />
                </View>
              </Row>
              <T variant="small">Com o fechamento e o vencimento, o app calcula suas faturas futuras e o melhor dia de compra.</T>
            </>
          ) : null}
        </Card>
        <Button label="Continuar" onPress={() => setStep(3)} disabled={hasCard && !!cardName.trim() && (!closing || !due)} />
      </Screen>
    );
  }

  return (
    <Screen>
      {header}
      <T variant="title">Como prefere começar?</T>
      <T variant="muted">Se você já está no meio do mês, o extrato poupa trabalho: o app lê tudo e encontra suas contas fixas e parcelas.</T>
      <Card onPress={() => finish('/importar')} variant="insight">
        <Row gap={S.md}>
          <IconBadge icon="cloud-upload" color={C.gold} size={42} />
          <View style={{ flex: 1 }}>
            <T variant="bodyStrong">Importar meu extrato</T>
            <T variant="small">Arquivo OFX ou CSV do app do banco. Recomendado.</T>
          </View>
        </Row>
      </Card>
      <Card onPress={() => finish('/')}>
        <Row gap={S.md}>
          <IconBadge icon="create" color={C.blue} size={42} />
          <View style={{ flex: 1 }}>
            <T variant="bodyStrong">Começar do zero</T>
            <T variant="small">Vou lançando meus gastos a partir de hoje.</T>
          </View>
        </Row>
      </Card>
    </Screen>
  );
}
