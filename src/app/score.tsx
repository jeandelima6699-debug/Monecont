import { Ionicons } from '@expo/vector-icons';
import { router, type Href } from 'expo-router';
import { useMemo } from 'react';
import { View } from 'react-native';

import { creditScoreTips, type FinanceState, type ScoreTip } from '@/core';
import { useToday } from '@/store/derived';
import { useFinance } from '@/store/useFinance';
import { Button, Card, IconBadge, Pill, Row, Screen, SectionHeader, T, type IconName } from '@/ui/components';
import { alpha, C, S } from '@/ui/theme';

const STATUS: Record<ScoreTip['status'], { color: string; label: string; tone: 'coral' | 'mint' | 'blue' }> = {
  atencao: { color: C.coral, label: 'resolver primeiro', tone: 'coral' },
  ok: { color: C.mint, label: 'em dia', tone: 'mint' },
  dica: { color: C.blue, label: 'dica', tone: 'blue' },
};

/** Como subir o score: o que os birôs medem, olhando os dados da própria pessoa. */
export default function Score() {
  const s = useFinance();
  const todayISO = useToday();
  const tips = useMemo(() => creditScoreTips(s as FinanceState, todayISO), [s, todayISO]);
  const fix = tips.filter((t) => t.status === 'atencao');
  const rest = tips.filter((t) => t.status !== 'atencao');

  return (
    <Screen title="Subir seu score" back>
      <T variant="muted">
        O score vai de 0 a 1000 e é calculado pela Serasa, Boa Vista e SPC. Ninguém garante um número, mas eles medem sempre as mesmas coisas. Aqui está o que, nos seus dados, mais mexe nele.
      </T>

      <Card style={{ gap: 6, borderWidth: 1, borderColor: alpha(fix.length ? C.coral : C.mint, 0.5) }}>
        <Row gap={6}>
          <Ionicons name={fix.length ? 'alert-circle' : 'checkmark-circle'} size={18} color={fix.length ? C.coral : C.mint} />
          <T variant="bodyStrong" color={fix.length ? C.coral : C.mint} style={{ flex: 1 }}>
            {fix.length ? `${fix.length} ${fix.length === 1 ? 'ponto pesa' : 'pontos pesam'} contra você agora` : 'Nada nos seus dados pesando contra'}
          </T>
        </Row>
        <T variant="small">
          {fix.length
            ? 'Comece por eles: é o que mais faz o score cair e o que mais rápido ajuda quando é resolvido.'
            : 'Continue pagando em dia. O score sobe com o tempo, mês após mês de contas pagas.'}
        </T>
      </Card>

      {fix.length ? <SectionHeader title="Resolver primeiro" /> : null}
      {fix.map((t) => (
        <Tip key={t.id} t={t} />
      ))}

      <SectionHeader title="O que ajuda o score" />
      {rest.map((t) => (
        <Tip key={t.id} t={t} />
      ))}

      <Card variant="inner" style={{ gap: S.sm }}>
        <Row gap={S.md}>
          <IconBadge icon="card" color={C.gold} />
          <View style={{ flex: 1 }}>
            <T variant="bodyStrong">Cartão certo para reconstruir</T>
            <T variant="small">Sem anuidade e, se possível, com limite garantido: cada fatura paga em dia conta a seu favor.</T>
          </View>
        </Row>
        <Button label="Ver cartões para o meu momento" variant="ghost" onPress={() => router.push('/cartao-ideal')} />
      </Card>

      <T variant="small" color={C.faint}>
        Consulte seu score de graça nos apps da Serasa e da Boa Vista. O Monecont não consulta nem envia seus dados para os birôs.
      </T>
    </Screen>
  );
}

function Tip({ t }: { t: ScoreTip }) {
  const st = STATUS[t.status];
  return (
    <Card style={{ gap: S.sm }}>
      <Row gap={S.md} style={{ alignItems: 'flex-start' }}>
        <IconBadge icon={t.icon as IconName} color={st.color} size={34} />
        <View style={{ flex: 1, gap: 4 }}>
          <View style={{ alignSelf: 'flex-start' }}>
            <Pill tone={st.tone}>{st.label}</Pill>
          </View>
          <T variant="bodyStrong">{t.title}</T>
          <T variant="small">{t.body}</T>
        </View>
      </Row>
      {t.route ? <Button label="Ver agora" variant="ghost" onPress={() => router.push(t.route as Href)} style={{ alignSelf: 'flex-start', paddingVertical: 8 }} /> : null}
    </Card>
  );
}
