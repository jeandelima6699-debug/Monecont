import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Platform, Share, View } from 'react-native';

import {
  ACHIEVEMENTS,
  CHALLENGE_DAYS,
  CHALLENGES,
  challengeStatus,
  earnedProDays,
  inviteCode,
  inviteLink,
  MEDAL_XP,
  WEEKS_PER_REWARD,
  type ChallengeStatus,
  type Medal,
} from '@/core';
import { referralCount } from '@/lib/invite';
import { siteUrl } from '@/lib/supabase';
import { useCloud } from '@/store/cloud';
import { useOverview } from '@/store/derived';
import { useFinance } from '@/store/useFinance';
import { Bar, Button, Card, IconBadge, Pill, Row, Screen, SectionHeader, Spread, T, type IconName } from '@/ui/components';
import { alpha, C, F, S, tint } from '@/ui/theme';

const MEDAL: Record<Medal, { label: string; color: string }> = {
  ouro: { label: 'Ouro', color: '#F5C84D' },
  prata: { label: 'Prata', color: '#C9D8E2' },
  bronze: { label: 'Bronze', color: '#E39A6B' },
};

function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  return ((parts[0][0] ?? '') + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase();
}

export default function Perfil() {
  const s = useFinance();
  const o = useOverview();
  const userId = useCloud((c) => c.userId);
  const [referrals, setReferrals] = useState<number | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!userId) return;
    let alive = true;
    void referralCount().then((n) => alive && setReferrals(n));
    return () => {
      alive = false;
    };
  }, [userId]);

  const name = s.profile.fullName || s.profile.name || 'Você';
  const unlocked = new Set(s.progress.achievements.map((a) => a.id));
  const runs = s.progress.challenges ?? [];
  const medals = runs.filter((r) => r.finishedAt && r.medal);
  const active = runs
    .filter((r) => !r.finishedAt)
    .map((r) => challengeStatus(s, r, o.todayISO))
    .filter((st): st is ChallengeStatus => !!st);
  const available = CHALLENGES.filter((c) => !active.some((a) => a.def.id === c.id));
  const pro = earnedProDays(s.progress, referrals ?? 0);
  const organized = new Set(s.progress.organizedWeeks).size;
  const link = userId ? inviteLink(siteUrl(), inviteCode(userId)) : null;

  const shareInvite = async () => {
    if (!link) return;
    const message = `Estou organizando meu dinheiro com o Monecont. Crie sua conta pelo meu convite: ${link}`;
    if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.clipboard) {
      try {
        await navigator.clipboard.writeText(link);
        setCopied(true);
        setTimeout(() => setCopied(false), 2500);
      } catch {
        // Sem permissão para copiar: o link continua visível na tela.
      }
      return;
    }
    await Share.share({ message });
  };

  return (
    <Screen title="Perfil" back>
      <Card style={{ gap: S.md }}>
        <Row gap={S.md}>
          <View style={{ width: 58, height: 58, borderRadius: 29, backgroundColor: tint.gold, borderWidth: 1.5, borderColor: alpha(C.gold, 0.6), alignItems: 'center', justifyContent: 'center' }}>
            <T variant="h2" color={C.gold} style={{ fontFamily: F.display }}>{initials(name)}</T>
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <T variant="h3" numberOfLines={1}>{name}</T>
            <T variant="small" numberOfLines={1}>
              {s.profile.name ? `Chamado de ${s.profile.name}` : 'Como quer ser chamado?'} ·{' '}
              <T variant="small" color={C.gold} onPress={() => router.push('/ajustes')}>editar</T>
            </T>
          </View>
        </Row>
        <Spread>
          <Row gap={6}>
            <Pill tone="gold" icon="flash">{`Nível ${o.level.level}`}</Pill>
            <Pill tone="blue" icon="shield-checkmark">{o.score.league}</Pill>
          </Row>
          <T variant="small" color={C.gold}>{`${s.progress.xp.toLocaleString('pt-BR')} XP`}</T>
        </Spread>
        <Bar value={o.level.progress} color={C.gold} />
        <T variant="small">{o.level.needed - o.level.current} XP para o nível {o.level.level + 1}. XP vem de comportamento, nunca de gastar.</T>
      </Card>

      <SectionHeader title="Broches" />
      <T variant="small">
        {unlocked.size} de {ACHIEVEMENTS.length} conquistas
        {medals.length ? ` · ${medals.length} ${medals.length === 1 ? 'broche' : 'broches'} de desafio` : '. Termine um desafio para ganhar broches.'}
      </T>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.sm }}>
        {medals.map((r) => {
          const def = CHALLENGES.find((c) => c.id === r.id);
          const m = MEDAL[r.medal!];
          return (
            <View key={`${r.id}-${r.startedAt}`} style={[badge, { backgroundColor: alpha(m.color, 0.14), borderWidth: 1, borderColor: alpha(m.color, 0.5) }]}>
              <Ionicons name="ribbon" size={22} color={m.color} />
              <T variant="small" color={m.color} style={badgeText}>{m.label}</T>
              <T variant="small" color={C.muted} style={[badgeText, { fontSize: 9 }]} numberOfLines={2}>{def?.title ?? 'Desafio'}</T>
            </View>
          );
        })}
        {ACHIEVEMENTS.map((a) => {
          const on = unlocked.has(a.id);
          return (
            <View key={a.id} style={[badge, { backgroundColor: on ? tint.gold : C.surface }]}>
              <Ionicons name={(on ? a.icon : 'lock-closed') as IconName} size={22} color={on ? C.gold : C.faint} />
              <T variant="small" color={on ? C.gold : C.faint} style={badgeText} numberOfLines={2}>{a.title}</T>
            </View>
          );
        })}
      </View>

      <SectionHeader title="Desafios de 30 dias" />
      <T variant="small">Sem culpa: um deslize não zera nada, só aquele dia não conta. No fim, você leva o broche que conquistou.</T>
      {active.map((st) => (
        <ActiveChallenge key={st.def.id} st={st} />
      ))}
      {available.map((c) => (
        <Card key={c.id} style={{ gap: S.sm }}>
          <Row gap={S.sm}>
            <IconBadge icon={c.icon as IconName} color={C.blue} size={34} />
            <View style={{ flex: 1 }}>
              <T variant="bodyStrong">{c.title}</T>
              <T variant="small">{c.description}</T>
            </View>
          </Row>
          <Row gap={6} style={{ flexWrap: 'wrap' }}>
            {(['ouro', 'prata', 'bronze'] as Medal[]).map((m) => (
              <View key={m} style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 99, backgroundColor: alpha(MEDAL[m].color, 0.12) }}>
                <Ionicons name="ribbon" size={11} color={MEDAL[m].color} />
                <T variant="small" color={MEDAL[m].color} style={{ fontSize: 11 }}>{`${c.tiers[m]} ${c.kind === 'guardar' ? 'sem.' : 'dias'} · +${MEDAL_XP[m]} XP`}</T>
              </View>
            ))}
          </Row>
          <Button label="Começar hoje" variant="ghost" icon="play" onPress={() => useFinance.getState().startChallenge(c.id)} />
        </Card>
      ))}

      <SectionHeader title="Dias de Pro ganhos" />
      <Card style={{ gap: S.sm }}>
        <Spread>
          <Row gap={S.sm}>
            <IconBadge icon="diamond" color={C.gold} size={34} />
            <View>
              <T variant="h2" color={C.gold}>{pro.total} dias</T>
              <T variant="small">de Pro guardados para você</T>
            </View>
          </Row>
        </Spread>
        <View style={{ gap: 4 }}>
          <Spread>
            <T variant="small">Semanas organizadas: {organized}</T>
            <T variant="small" color={C.mint}>{pro.fromWeeks} dias</T>
          </Spread>
          <Bar value={(WEEKS_PER_REWARD - pro.weeksToNext) / WEEKS_PER_REWARD} color={C.gold} height={6} />
          <T variant="small">
            {pro.weeksToNext === 1 ? 'Falta 1 semana organizada' : `Faltam ${pro.weeksToNext} semanas organizadas`} para mais 7 dias. Não precisam ser seguidas.
          </T>
        </View>
        <Spread>
          <T variant="small">Amigos que entraram pelo seu convite: {referrals ?? 0}</T>
          <T variant="small" color={C.mint}>{pro.fromReferrals} dias</T>
        </Spread>
        <View style={{ padding: S.sm, borderRadius: 10, backgroundColor: tint.blue }}>
          <T variant="small" color={C.blue}>Os dias ficam guardados e passam a valer quando o Pro abrir.</T>
        </View>
      </Card>

      <SectionHeader title="Convide um amigo" />
      <Card style={{ gap: S.sm }}>
        <Row gap={S.sm}>
          <IconBadge icon="gift" color={C.mint} size={34} />
          <View style={{ flex: 1 }}>
            <T variant="bodyStrong">1 mês de Pro por amigo</T>
            <T variant="small">Vale quando o amigo cria a conta pelo seu link e confirma o e-mail.</T>
          </View>
        </Row>
        {link ? (
          <>
            <View style={{ padding: S.sm, borderRadius: 10, backgroundColor: C.surface2 }}>
              <T variant="small" color={C.text} numberOfLines={1} style={{ fontFamily: F.mono }}>{link}</T>
            </View>
            <Button label={copied ? 'Link copiado!' : Platform.OS === 'web' ? 'Copiar meu link' : 'Enviar meu link'} icon={copied ? 'checkmark' : 'share-social'} onPress={shareInvite} />
          </>
        ) : (
          <T variant="small">Entre na sua conta Monecont para ter um link de convite.</T>
        )}
      </Card>
    </Screen>
  );
}

function ActiveChallenge({ st }: { st: ChallengeStatus }) {
  const stop = useFinance((s) => s.stopChallenge);
  const [confirm, setConfirm] = useState(false);
  const isWeeks = st.def.kind === 'guardar';
  const progress = isWeeks ? st.score / st.def.total : st.day / CHALLENGE_DAYS;
  const m = st.medal ? MEDAL[st.medal] : null;

  return (
    <Card style={{ gap: S.sm, borderWidth: 1, borderColor: alpha(C.gold, 0.4) }}>
      <Row gap={S.sm}>
        <IconBadge icon={st.def.icon as IconName} color={C.gold} size={34} />
        <View style={{ flex: 1 }}>
          <T variant="bodyStrong">{st.def.title}</T>
          <T variant="small">Dia {st.day} de {CHALLENGE_DAYS}</T>
        </View>
        {m ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 99, backgroundColor: alpha(m.color, 0.14) }}>
            <Ionicons name="ribbon" size={12} color={m.color} />
            <T variant="small" color={m.color} style={{ fontSize: 11 }}>{m.label}</T>
          </View>
        ) : null}
      </Row>
      <Bar value={progress} color={C.gold} />
      <T variant="small">
        {isWeeks
          ? `${st.score} de ${st.def.total} ${st.def.unit}.`
          : `${st.score} ${st.def.unit}${st.slips ? ` · ${st.slips} ${st.slips === 1 ? 'dia' : 'dias'} com deslize` : ''}.`}{' '}
        {m ? `O broche de ${m.label.toLowerCase()} ainda está ao seu alcance.` : 'Siga até o fim: cada dia limpo conta.'}
      </T>
      {confirm ? (
        <Row gap={S.sm}>
          <Button label="Desistir" variant="danger" onPress={() => stop(st.def.id)} style={{ flex: 1 }} />
          <Button label="Continuar" variant="ghost" onPress={() => setConfirm(false)} style={{ flex: 1 }} />
        </Row>
      ) : (
        <T variant="small" color={C.faint} onPress={() => setConfirm(true)}>Parar este desafio</T>
      )}
    </Card>
  );
}

const badge = {
  width: '22.5%' as const,
  aspectRatio: 1,
  borderRadius: 14,
  alignItems: 'center' as const,
  justifyContent: 'center' as const,
  padding: 6,
  gap: 3,
};
const badgeText = { textAlign: 'center' as const, fontSize: 10, lineHeight: 12 };
