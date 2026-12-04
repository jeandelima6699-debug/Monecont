import { Ionicons } from '@expo/vector-icons';
import { router, type Href } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import {
  ACHIEVEMENTS,
  debtOrder,
  formatBRL,
  goalProgress,
  goalStatus,
  missionKey,
  monthYearLabel,
  projectedCompletion,
  weeklyMissions,
  type Goal,
  type GoalStatus,
} from '@/core';
import { useOverview } from '@/store/derived';
import { useFinance } from '@/store/useFinance';
import { GoalGrowth } from '@/ui/goalGrowth';
import { Bar, Button, Card, Empty, IconBadge, MoneyField, Pill, Row, Screen, SectionHeader, Spread, T, type IconName } from '@/ui/components';
import { C, S, tint } from '@/ui/theme';

const STATUS: Record<GoalStatus, { label: string; tone: 'mint' | 'coral' | 'amber' | 'blue' }> = {
  concluida: { label: 'concluída', tone: 'mint' },
  no_ritmo: { label: 'no ritmo', tone: 'mint' },
  atrasada: { label: 'atrasada', tone: 'coral' },
  sem_aporte: { label: 'sem aporte', tone: 'amber' },
};

export default function Metas() {
  const s = useFinance();
  const o = useOverview();
  const missions = weeklyMissions(s, o.todayISO);
  const unlocked = new Set(s.progress.achievements.map((a) => a.id));
  const debts = s.profile.objective === 'sair_dividas' ? debtOrder(s.goals, 'avalanche') : [];

  return (
    <Screen title="Metas" right={<Pill tone="gold">{`${s.progress.xp.toLocaleString('pt-BR')} XP`}</Pill>}>
      <Card>
        <Spread>
          <View>
            <T variant="small">Nível {o.level.level} · {o.score.league}</T>
            <T variant="h3">{o.level.needed - o.level.current} XP para o nível {o.level.level + 1}</T>
          </View>
          <IconBadge icon="trophy" color={C.gold} size={40} />
        </Spread>
        <Bar value={o.level.progress} color={C.gold} />
        <T variant="small">XP vem de comportamento: lançar, revisar, pagar em dia e guardar. Nunca de gastar.</T>
      </Card>

      <SectionHeader title="Missões da semana" />
      <Card>
        {missions.map((m, i) => {
          const claimed = s.progress.completedMissions.includes(missionKey(m.id, o.todayISO));
          return (
            <View key={m.id} style={{ gap: 6, paddingVertical: 8, borderBottomWidth: i === missions.length - 1 ? 0 : 1, borderBottomColor: C.line }}>
              <Spread>
                <Pressable style={{ flex: 1 }} onPress={() => m.route && router.push(m.route as Href)}>
                  <T variant="bodyStrong">{m.title}</T>
                  <T variant="small">{m.description}</T>
                </Pressable>
                {claimed ? (
                  <Pill tone="mint" icon="checkmark">feita</Pill>
                ) : m.done || m.manual ? (
                  <Pressable onPress={() => s.completeMission(m.id, m.xp, m.title)} style={{ backgroundColor: C.gold, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 6 }}>
                    <T variant="small" color={C.goldInk} style={{ fontWeight: '700' }}>{m.manual && !m.done ? 'Fiz' : 'Resgatar'} +{m.xp}</T>
                  </Pressable>
                ) : (
                  <Pill tone="gold">{`+${m.xp} XP`}</Pill>
                )}
              </Spread>
              {!claimed && m.target > 1 && <Bar value={m.current / m.target} color={C.gold} height={6} />}
            </View>
          );
        })}
      </Card>

      <SectionHeader title="Suas metas" action="+ nova meta" onAction={() => router.push('/meta-form')} />
      {s.goals.length === 0 ? (
        <Empty
          icon="flag"
          title="Nenhuma meta ainda"
          body="Comece pela reserva de emergência: o app calcula o valor ideal pelo seu custo de vida."
          action="Criar minha primeira meta"
          onAction={() => router.push('/meta-form')}
        />
      ) : (
        s.goals.map((g) => <GoalCard key={g.id} goal={g} month={o.month} todayISO={o.todayISO} />)
      )}

      {debts.length > 1 && (
        <Card variant="insight">
          <T variant="bodyStrong">Ordem para quitar (avalanche)</T>
          <T variant="small">Maior juros primeiro: você paga menos no total. Enquanto isso, pague o mínimo das outras.</T>
          {debts.map((d, i) => (
            <T key={d.id}>{i + 1}. {d.name} · {d.interestRate ?? 0}% a.m.</T>
          ))}
        </Card>
      )}

      <SectionHeader title="Conquistas" action="Broches e desafios" onAction={() => router.push('/perfil')} />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.sm }}>
        {ACHIEVEMENTS.map((a) => {
          const on = unlocked.has(a.id);
          return (
            <View key={a.id} style={{ width: '23%', minWidth: 72, flexGrow: 1, aspectRatio: 1, borderRadius: 14, backgroundColor: on ? tint.gold : C.surface, alignItems: 'center', justifyContent: 'center', padding: 6, gap: 4 }}>
              <Ionicons name={(on ? a.icon : 'lock-closed') as IconName} size={22} color={on ? C.gold : C.faint} />
              <T variant="small" color={on ? C.gold : C.faint} style={{ textAlign: 'center', fontSize: 10, lineHeight: 12 }}>{a.title}</T>
            </View>
          );
        })}
      </View>
    </Screen>
  );
}

function GoalCard({ goal: g, month, todayISO }: { goal: Goal; month: string; todayISO: string }) {
  const contribute = useFinance((s) => s.contributeGoal);
  const accounts = useFinance((s) => s.accounts);
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState(0);
  // De onde sai o dinheiro: uma das contas ou "fora das contas" (null). Toque troca.
  const [from, setFrom] = useState<string | null>(accounts[0]?.id ?? null);
  const [done, setDone] = useState('');
  const status = STATUS[goalStatus(g, month)];
  const eta = projectedCompletion(g, month);
  const pct = goalProgress(g);
  const fromName = accounts.find((a) => a.id === from)?.name;
  const options: (string | null)[] = [...accounts.map((a) => a.id), null];
  const nextFrom = () => setFrom(options[(options.indexOf(from) + 1) % options.length] ?? null);
  const save = (v: number) => {
    contribute(g.id, v, from);
    setDone(fromName ? `${formatBRL(v)} saiu de ${fromName} e foi para a meta.` : `${formatBRL(v)} guardado na meta.`);
    setTimeout(() => setDone(''), 4000);
  };

  return (
    <Card>
      <Spread>
        <Pressable onPress={() => router.push({ pathname: '/meta-form', params: { id: g.id } })} style={{ flex: 1 }}>
          <T variant="bodyStrong">{g.name}</T>
        </Pressable>
        <Pill tone={status.tone}>{status.label}</Pill>
      </Spread>
      <Spread>
        <T variant="money" style={{ fontSize: 19, fontWeight: '700' }}>{formatBRL(g.saved)}</T>
        <T variant="small">de {formatBRL(g.target)}</T>
      </Spread>
      <Bar value={pct} height={10} color={status.tone === 'coral' ? C.coral : C.mint} />
      <Spread>
        <T variant="small">{Math.round(pct * 100)}%{g.monthlyContribution > 0 ? ` · ${formatBRL(g.monthlyContribution)}/mês` : ''}</T>
        <T variant="small">{eta ? `previsão ${monthYearLabel(eta)}` : 'defina um aporte'}</T>
      </Spread>
      <GoalGrowth goal={g} todayISO={todayISO} />
      {open ? (
        <View style={{ gap: S.sm }}>
          <MoneyField label="Quanto guardou agora?" value={value} onChange={setValue} autoFocus />
          <Row>
            <Button label="Cancelar" variant="ghost" onPress={() => setOpen(false)} style={{ flex: 1 }} />
            <Button
              label="Guardar"
              onPress={() => {
                if (value > 0) save(value);
                setValue(0);
                setOpen(false);
              }}
              disabled={value <= 0}
              style={{ flex: 1 }}
            />
          </Row>
        </View>
      ) : (
        <Row>
          {[5000, 10000].map((v) => (
            <Button key={v} label={`+${formatBRL(v).replace(',00', '')}`} variant="ghost" onPress={() => save(v)} style={{ flex: 1, paddingVertical: 9 }} />
          ))}
          <Button label="Outro" variant="ghost" onPress={() => setOpen(true)} style={{ flex: 1, paddingVertical: 9 }} />
        </Row>
      )}
      {accounts.length > 0 ? (
        <Pressable onPress={nextFrom} hitSlop={8} accessibilityRole="button" accessibilityLabel="Trocar de onde sai o dinheiro">
          <Row style={{ gap: 6 }}>
            <Ionicons name="swap-horizontal" size={14} color={C.muted} />
            <T variant="small">{fromName ? `Sai de: ${fromName}` : 'Guardado fora das contas (não mexe no saldo)'}</T>
          </Row>
        </Pressable>
      ) : null}
      {done ? (
        <T variant="small" color={C.mint}>
          {done}
        </T>
      ) : null}
    </Card>
  );
}
