import { Ionicons } from '@expo/vector-icons';
import { Redirect } from 'expo-router';
import { Tabs } from 'expo-router/js-tabs';
import { useEffect } from 'react';
import { Platform } from 'react-native';

import { listPayments, today } from '@/core';
import { syncReminders } from '@/lib/notifications';
import { useCloud } from '@/store/cloud';
import { useFinance } from '@/store/useFinance';
import type { IconName } from '@/ui/components';
import { C, F } from '@/ui/theme';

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

  const signedOut = useCloud((s) => s.status === 'signedOut');
  if (signedOut || !onboarded) return <Redirect href="/onboarding" />;

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: C.gold,
        tabBarInactiveTintColor: C.muted,
        tabBarStyle: { backgroundColor: C.bg, borderTopColor: '#1E3150', ...(Platform.OS === 'web' ? { height: 64, paddingTop: 6, paddingBottom: 8 } : null) },
        tabBarLabelStyle: { fontFamily: F.bodyMedium, fontSize: 11 },
        sceneStyle: { backgroundColor: C.bg },
      }}>
      {TABS.map((t) => (
        <Tabs.Screen
          key={t.name}
          name={t.name}
          options={{
            title: t.title,
            tabBarIcon: ({ color, focused, size }) => <Ionicons name={focused ? t.iconOn : t.icon} size={size ?? 22} color={String(color)} />,
          }}
        />
      ))}
    </Tabs>
  );
}
