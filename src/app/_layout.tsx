import { Inter_400Regular, Inter_500Medium, Inter_600SemiBold, useFonts } from '@expo-google-fonts/inter';
import { JetBrainsMono_500Medium, JetBrainsMono_700Bold } from '@expo-google-fonts/jetbrains-mono';
import { Sora_600SemiBold, Sora_700Bold, Sora_800ExtraBold } from '@expo-google-fonts/sora';
import { DarkTheme, router, Stack, ThemeProvider, useSegments } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { View } from 'react-native';

import { captureInviteFromUrl } from '@/lib/invite';
import { startCloud, useCloud } from '@/store/cloud';
import { useFinance } from '@/store/useFinance';
import { Celebrations } from '@/ui/Celebrations';
import { Confetti } from '@/ui/confetti';
import { C } from '@/ui/theme';

SplashScreen.preventAutoHideAsync();
startCloud();
void captureInviteFromUrl();

/** Telas que abrem sem login. */
const PUBLIC = new Set(['onboarding', 'entrar', 'termos', 'privacidade', 'planos', 'nova-senha']);

const theme = {
  ...DarkTheme,
  colors: { ...DarkTheme.colors, background: C.bg, card: C.bg, text: C.text, border: C.line, primary: C.gold },
};

export default function RootLayout() {
  const [fontsLoaded] = useFonts({
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Sora_600SemiBold,
    Sora_700Bold,
    Sora_800ExtraBold,
    JetBrainsMono_500Medium,
    JetBrainsMono_700Bold,
  });
  const hydrated = useFinance((s) => s.hydrated);
  const status = useCloud((s) => s.status);
  const firstSyncDone = useCloud((s) => s.firstSyncDone);
  const recovering = useCloud((s) => s.recovering);
  const conflict = useCloud((s) => !!s.conflict);
  const authReady = status === 'disabled' || status === 'signedOut' || (status === 'signedIn' && firstSyncDone);
  const ready = fontsLoaded && hydrated && authReady;
  const segments = useSegments();
  const first = (segments[0] as string | undefined) ?? '';

  // Conta obrigatória: sem login, só a abertura e as páginas públicas.
  useEffect(() => {
    if (!ready) return;
    if (status === 'signedOut' && !PUBLIC.has(first)) router.replace('/onboarding');
    else if (status === 'signedIn' && recovering && first !== 'nova-senha') router.replace('/nova-senha');
    else if (status === 'signedIn' && conflict && first !== 'sincronizar' && first !== 'ajustes') router.replace('/sincronizar');
    else if (status === 'signedIn' && first === 'entrar') router.replace('/');
  }, [ready, status, recovering, conflict, first]);

  useEffect(() => {
    if (ready) SplashScreen.hideAsync();
  }, [ready]);

  if (!ready) return <View style={{ flex: 1, backgroundColor: C.bg }} />;

  return (
    <ThemeProvider value={theme}>
      <StatusBar style="light" />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: C.bg } }}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="onboarding" options={{ gestureEnabled: false }} />
      </Stack>
      <Confetti />
      <Celebrations />
    </ThemeProvider>
  );
}
