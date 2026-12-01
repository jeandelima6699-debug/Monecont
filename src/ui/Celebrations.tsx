import { Ionicons } from '@expo/vector-icons';
import { useEffect } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useFinance } from '@/store/useFinance';
import { alpha, C, F, R } from './theme';

/** Aviso de conquista/missão no topo da tela. Some sozinho em 4 segundos. */
export function Celebrations() {
  const current = useFinance((s) => s.celebrations[0]);
  const dismiss = useFinance((s) => s.dismissCelebration);
  const insets = useSafeAreaInsets();

  useEffect(() => {
    if (!current) return;
    const t = setTimeout(dismiss, 4000);
    return () => clearTimeout(t);
  }, [current, dismiss]);

  if (!current) return null;
  return (
    <View pointerEvents="box-none" style={[StyleSheet.absoluteFill, { top: insets.top + 8, alignItems: 'center' }]}>
      <Pressable onPress={dismiss} style={styles.toast} accessibilityRole="alert">
        <View style={styles.icon}>
          <Ionicons name="trophy" size={18} color={C.gold} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>{current.title}</Text>
          <Text style={styles.body}>{current.body}</Text>
        </View>
        {current.xp > 0 ? <Text style={styles.xp}>+{current.xp} XP</Text> : null}
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  toast: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: C.surface2,
    borderColor: alpha(C.gold, 0.5),
    borderWidth: 1,
    borderRadius: R.lg,
    padding: 12,
    marginHorizontal: 16,
    maxWidth: 520,
    width: '92%',
    shadowColor: '#000',
    shadowOpacity: 0.35,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
    elevation: 8,
  },
  icon: { width: 36, height: 36, borderRadius: 12, backgroundColor: alpha(C.gold, 0.15), alignItems: 'center', justifyContent: 'center' },
  title: { color: C.text, fontFamily: F.displaySemi, fontSize: 14 },
  body: { color: C.muted, fontFamily: F.body, fontSize: 12 },
  xp: { color: C.gold, fontFamily: F.monoBold, fontSize: 13 },
});
