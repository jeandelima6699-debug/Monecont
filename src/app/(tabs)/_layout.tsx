import { Ionicons } from '@expo/vector-icons';
import { Redirect } from 'expo-router';
import { BottomTabBar, Tabs } from 'expo-router/js-tabs';
import { useEffect } from 'react';
import { Platform, useWindowDimensions, View } from 'react-native';

import { listPayments, today } from '@/core';
import { syncReminders } from '@/lib/notifications';
import { useCloud } from '@/store/cloud';
import { useFinance } from '@/store/useFinance';
import type { IconName } from '@/ui/components';
import { alpha, C, F, TAB_BAR_MAX, WIDE_BREAKPOINT } from '@/ui/theme';

const TABS: { name: string; title: string; icon: IconName; iconOn: IconName }[] = [
  { name: 'index', title: 'Início', icon: 'home-outline', iconOn: 'home' },
  { name: 'futuro', title: 'Futuro', icon: 'calendar-outline', iconOn: 'calendar' },
  { name: 'lancar', title: 'Lançar', icon: 'add-circle-outline', iconOn: 'add-circle' },
  { name: 'metas', title: 'Metas', icon: 'flag-outline', iconOn: 'flag' },
  { name: 'consultor', title: 'Consultor', icon: 'sparkles-outline', iconOn: 'sparkles' },
];

export default function TabsLayout() {
  const onboarded = useFinance((s) => s.profile.onboarded);
  const checkAchievements = useFinance((s) => s.checkAchievements);
  const dataVersion = useFinance((s) => s.transactions.length + s.goals.length + s.imports.length + s.recurrences.length + s.plans.length);

  useEffect(() => {
    if (onboarded) checkAchievements();
  }, [onboarded, dataVersion, checkAchievements]);

  // Lembretes de contas: reagenda quando algo que vence muda.
  const paymentsKey = useFinance((s) =>
    JSON.stringify([s.bills, s.recurrences.map((r) => [r.id, r.dayOfMonth, r.active, r.paidMonths.length]), s.cards.map((c) => [c.id, c.dueDay, c.paidInvoices.length])]),
  );
  useEffect(() => {
    if (!onboarded) return;
    const payments = listPayments(useFinance.getState(), today(), 2);
    syncReminders(payments);
  }, [onboarded, paymentsKey]);

  // No computador a barra não estica de ponta a ponta: fica centralizada, do tamanho de um celular.
  const { width } = useWindowDimensions();
  const barMargin = Math.max(14, (width - TAB_BAR_MAX) / 2);
  // No computador a barra de baixo vira menu lateral fixo, que não cobre o conteúdo.
  const wide = width >= WIDE_BREAKPOINT;

  const signedOut = useCloud((s) => s.status === 'signedOut');
  if (signedOut || !onboarded) return <Redirect href="/onboarding" />;

  return (
    <Tabs
      // No computador o menu lateral (no layout raiz) substitui a barra de baixo.
      tabBar={(props) => (wide ? null : <BottomTabBar {...props} />)}
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: C.gold,
        tabBarInactiveTintColor: C.muted,
        // Barra flutuante e arredondada, descolada da borda.
        tabBarStyle: {
          position: 'absolute',
          left: 0,
          right: 0,
          marginHorizontal: barMargin,
          bottom: Platform.OS === 'web' ? 14 : 22,
          height: 72,
          paddingTop: 7,
          paddingBottom: 7,
          borderRadius: 26,
          // Vidro: a mesma cor da barra, meio transparente, com desfoque do que passa por baixo.
          backgroundColor: alpha(C.surface, 0.78),
          ...(Platform.OS === 'web' ? ({ backdropFilter: 'blur(18px) saturate(140%)', WebkitBackdropFilter: 'blur(18px) saturate(140%)' } as object) : null),
          borderTopWidth: 1,
          borderWidth: 1,
          borderColor: alpha(C.lineStrong, 0.55),
          borderTopColor: alpha(C.lineStrong, 0.55),
          shadowColor: '#000',
          shadowOpacity: 0.45,
          shadowRadius: 18,
          shadowOffset: { width: 0, height: 8 },
          elevation: 12,
        },
        // lineHeight explícito: sem ele o texto ficava com 10 px de altura e cortava embaixo.
        tabBarLabelStyle: { fontFamily: F.bodyMedium, fontSize: 11, lineHeight: 15, marginTop: 1 },
        tabBarLabelPosition: 'below-icon',
        sceneStyle: { backgroundColor: C.bg },
      }}>
      {TABS.map((t) =>
        t.name === 'lancar' ? (
          <Tabs.Screen
            key={t.name}
            name={t.name}
            options={{
              title: t.title,
              tabBarLabel: () => null,
              tabBarIcon: ({ focused }) => (
                // Botão central lima: lançar está sempre a um toque.
                <View
                  style={{
                    width: 54,
                    height: 54,
                    borderRadius: 20,
                    marginTop: -2,
                    backgroundColor: C.gold,
                    alignItems: 'center',
                    justifyContent: 'center',
                    transform: [{ rotate: focused ? '45deg' : '0deg' }],
                    shadowColor: C.gold,
                    shadowOpacity: 0.45,
                    shadowRadius: 12,
                    shadowOffset: { width: 0, height: 4 },
                    elevation: 6,
                  }}>
                  <Ionicons name="add" size={30} color={C.goldInk} />
                </View>
              ),
              tabBarAccessibilityLabel: 'Lançar gasto ou receita',
            }}
          />
        ) : (
          <Tabs.Screen
            key={t.name}
            name={t.name}
            options={{
              title: t.title,
              tabBarIcon: ({ color, focused }) => (
                <View style={{ alignItems: 'center', gap: 3 }}>
                  <Ionicons name={focused ? t.iconOn : t.icon} size={22} color={String(color)} />
                  <View style={{ width: 4, height: 4, borderRadius: 2, backgroundColor: focused ? C.gold : 'transparent' }} />
                </View>
              ),
            }}
          />
        ),
      )}
    </Tabs>
  );
}
