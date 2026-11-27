import { Ionicons } from '@expo/vector-icons';
import { router, type Href } from 'expo-router';
import { Pressable, View } from 'react-native';

import { formatBRL, formatDateBR, monthLabel, weeklyMissions } from '@/core';
import { useOverview } from '@/store/derived';
import { useFinance } from '@/store/useFinance';
import { ScoreRing } from '@/ui/charts';
import { Bar, Card, Money, Pill, Row, Screen, SectionHeader, Spread, T, ListRow } from '@/ui/components';
import { C, S } from '@/ui/theme';

const WEEKDAYS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];

export default function Home() {
  const s = useFinance();
  const o = useOverview();
  const d = new Date();
  const greeting = `${WEEKDAYS[d.getDay()]}, ${d.getDate()} de ${monthLabel(o.month, true)}`;
  const insight = o.insights[0];
  const next = o.payments.filter((p) => !p.paid).slice(0, 3);
  const missions = weeklyMissions(s, o.todayISO);
  const mission = missions.find((m) => !m.done) ?? missions[0];
  const review = s.transactions.filter((t) => t.needsReview).length;
  const st = o.status;

  return (
    <Screen>
      <Spread style={{ marginTop: S.sm }}>
        <View>
          <T variant="small">{greeting}</T>
          <T variant="title">{s.profile.name ? `Olá, ${s.profile.name}` : 'Olá'}</T>
        </View>
        <Row>
          <Pill tone="gold">{`Nv ${o.level.level} · ${o.score.league}`}</Pill>
          <Pressable onPress={() => router.push('/ajustes')} hitSlop={10} accessibilityLabel="Ajustes">
            <Ionicons name="settings-outline" size={20} color={C.muted} />
          </Pressable>
        </Row>
      </Spread>

      <Card onPress={() => router.push('/indice')}>
        <Row gap={S.lg}>
          <ScoreRing score={o.score.total} />
          <View style={{ flex: 1, gap: 4 }}>
            <T variant="small">Índice Monecont</T>
            <T variant="bodyStrong">{scoreLabel(o.score.total)}</T>
            <T variant="small">Toque para ver o que compõe sua nota.</T>
          </View>
        </Row>
      </Card>

      <Card>
        <T variant="small">Livre para gastar em {monthLabel(o.month, true)}</T>
        <Money value={st.freeToSpend} big color={st.freeToSpend < 0 ? C.coral : C.text} />
        <Bar value={st.usedRatio} color={st.usedRatio > 0.9 ? C.coral : st.usedRatio > 0.7 ? C.gold : C.mint} />
        <Spread>
          <T variant="small">{Math.round(Math.min(st.usedRatio, 9.99) * 100)}% do variável usado</T>
          <T variant="small">{st.daysLeft} dias restantes</T>
        </Spread>
        <T variant="small" color={C.faint}>
          Renda {formatBRL(st.income)} menos {formatBRL(st.committed)} já comprometidos (fixas, parcelas, contas e metas).
        </T>
      </Card>

      {review > 0 && (
        <Card variant="inner" onPress={() => router.push('/revisar')}>
          <Spread>
            <Row>
              <Ionicons name="help-circle" size={18} color={C.gold} />
              <T variant="bodyStrong">{review} transação(ões) para revisar</T>
            </Row>
            <Ionicons name="chevron-forward" size={18} color={C.muted} />
          </Spread>
        </Card>
      )}

      {insight && (
        <Card variant="insight" onPress={() => router.push((insight.action?.route ?? '/consultor') as Href)}>
          <Spread>
            <Pill tone="gold" icon="sparkles">Consultor</Pill>
            <T variant="small">insight do dia</T>
          </Spread>
          <T variant="bodyStrong">{insight.title}</T>
          <T variant="muted">{insight.body}</T>
        </Card>
      )}

      <SectionHeader title="Próximas contas" action="ver todas" onAction={() => router.push('/contas')} />
      <Card>
        {next.length === 0 ? (
          <T variant="muted">Nada vencendo agora. Cadastre suas contas fixas para receber lembretes.</T>
        ) : (
          next.map((p, i) => (
            <ListRow
              key={p.key}
              last={i === next.length - 1}
              icon={p.kind === 'fatura' ? 'card' : p.kind === 'fixa' ? 'repeat' : 'receipt'}
              iconColor={p.overdue ? C.coral : p.kind === 'fatura' ? C.blue : C.gold}
              title={p.name}
              subtitle={p.overdue ? `Atrasada desde ${formatDateBR(p.dueDate)}` : `Vence ${formatDateBR(p.dueDate)}`}
              right={<Money value={p.amount} color={p.overdue ? C.coral : C.text} />}
              onPress={() => router.push('/contas')}
            />
          ))
        )}
      </Card>

      {mission && (
        <Card variant="inner" onPress={() => router.push('/metas')}>
          <Spread>
            <T variant="bodyStrong" style={{ flex: 1 }}>
              Missão · {mission.title}
            </T>
            <Pill tone={mission.done ? 'mint' : 'gold'}>{mission.done ? 'feita' : `+${mission.xp} XP`}</Pill>
          </Spread>
          <Bar value={mission.current / mission.target} color={C.gold} />
        </Card>
      )}

      <Row gap={S.sm}>
        <Shortcut icon="list" label="Extrato" href="/extrato" />
        <Shortcut icon="card" label="Cartões" href="/cartoes" />
        <Shortcut icon="repeat" label="Fixas" href="/fixas" />
        <Shortcut icon="cloud-upload" label="Importar" href="/importar" />
      </Row>
    </Screen>
  );
}

function Shortcut({ icon, label, href }: { icon: React.ComponentProps<typeof Ionicons>['name']; label: string; href: Href }) {
  return (
    <Card onPress={() => router.push(href)} style={{ flex: 1, alignItems: 'center', paddingVertical: S.md, paddingHorizontal: S.xs, gap: 6 }}>
      <Ionicons name={icon} size={20} color={C.gold} />
      <T variant="small" color={C.text}>{label}</T>
    </Card>
  );
}

function scoreLabel(score: number) {
  if (score >= 850) return 'Saúde financeira excelente';
  if (score >= 650) return 'Saúde financeira boa';
  if (score >= 400) return 'Em construção';
  return 'Começando a base';
}
