import { useEffect, useState } from 'react';
import { Animated, Easing, Platform, StyleSheet } from 'react-native';

import { LogoMark } from './brand';
import { C } from './theme';

/**
 * Abertura do app.
 * - Site: o selo se desenha em HTML/CSS (public/index.html) enquanto o código carrega.
 *   Quando o app fica pronto, esperamos o desenho terminar e o selo "atravessa" a tela sumindo.
 * - Celular: a tela de abertura do sistema mostra o selo parado; aqui ele pulsa e some do mesmo jeito.
 */

/** Tempo para o desenho do selo terminar (CSS de public/index.html). */
const DRAWN_AT_MS = 1250;
const FADE_MS = 450;

function leaveWebBoot() {
  if (typeof document === 'undefined') return;
  const boot = document.getElementById('boot');
  if (!boot) return;
  const wait = Math.max(0, DRAWN_AT_MS - performance.now());
  setTimeout(() => {
    boot.classList.add('out');
    setTimeout(() => boot.remove(), FADE_MS + 50);
  }, wait);
}

export function Intro({ ready }: { ready: boolean }) {
  useEffect(() => {
    if (ready && Platform.OS === 'web') leaveWebBoot();
  }, [ready]);
  if (Platform.OS === 'web' || !ready) return null;
  return <NativeIntro />;
}

function NativeIntro() {
  const [done, setDone] = useState(false);
  const v = useState(() => new Animated.Value(0))[0];
  useEffect(() => {
    Animated.sequence([
      Animated.timing(v, { toValue: 1, duration: 380, easing: Easing.out(Easing.back(2.2)), useNativeDriver: true }),
      Animated.delay(220),
      Animated.timing(v, { toValue: 2, duration: FADE_MS, easing: Easing.in(Easing.cubic), useNativeDriver: true }),
    ]).start(() => setDone(true));
  }, [v]);
  if (done) return null;
  const scale = v.interpolate({ inputRange: [0, 1, 2], outputRange: [1, 1.08, 1.3] });
  const opacity = v.interpolate({ inputRange: [0, 1, 1.4, 2], outputRange: [1, 1, 0.6, 0] });
  return (
    <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: C.bg, alignItems: 'center', justifyContent: 'center', opacity }]}>
      <Animated.View style={{ transform: [{ scale }] }}>
        <LogoMark size={120} tile={false} />
      </Animated.View>
    </Animated.View>
  );
}
