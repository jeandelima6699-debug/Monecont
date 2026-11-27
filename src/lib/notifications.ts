import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import { reminderSchedule, type Payment } from '@/core';

let configured = false;

/**
 * Reagenda os lembretes de contas: X dias antes e no dia do vencimento, às 9h.
 * No navegador não há notificação local, então não faz nada.
 */
export async function syncReminders(payments: Payment[]): Promise<void> {
  if (Platform.OS === 'web') return;
  try {
    if (!configured) {
      Notifications.setNotificationHandler({
        handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }),
      });
      configured = true;
    }
    const current = await Notifications.getPermissionsAsync();
    if (!current.granted) {
      const asked = await Notifications.requestPermissionsAsync();
      if (!asked.granted) return;
    }
    await Notifications.cancelAllScheduledNotificationsAsync();
    const now = Date.now();
    for (const p of payments) {
      if (p.paid) continue;
      for (const r of reminderSchedule(p)) {
        const [y, m, d] = r.date.split('-').map(Number);
        const when = new Date(y, m - 1, d, 9, 0, 0);
        if (when.getTime() <= now) continue;
        await Notifications.scheduleNotificationAsync({
          content: { title: r.title, body: r.body, data: { route: '/contas' } },
          trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: when },
        });
      }
    }
  } catch {
    // Lembrete é conveniência: se o aparelho recusar, o app segue funcionando.
  }
}
