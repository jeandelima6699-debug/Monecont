import { Inter_400Regular, Inter_500Medium, Inter_600SemiBold, useFonts } from '@expo-google-fonts/inter';
import { JetBrainsMono_500Medium, JetBrainsMono_700Bold } from '@expo-google-fonts/jetbrains-mono';
import { Sora_600SemiBold, Sora_700Bold, Sora_800ExtraBold } from '@expo-google-fonts/sora';
import { DarkTheme, router, Stack, ThemeProvider, useSegments } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { Platform, useWindowDimensions, View } from 'react-native';

import { captureInviteFromUrl } from '@/lib/invite';
import { startCloud, useCloud } from '@/store/cloud';
import { useFinance } from '@/store/useFinance';
import { Celebrations } from '@/ui/Celebrations';
import { Confetti } from '@/ui/confetti';
import { Sidebar } from '@/ui/sidebar';
import { C, WIDE_BREAKPOINT } from '@/ui/theme';

SplashScreen.preventAutoHideAsync();
startCloud();
void captureInviteFromUrl();
addWebIcons();

/** Site: ícone do Monecont ao "Adicionar à Tela de Início" (iPhone e Android) e cor da barra do navegador. */
function addWebIcons() {
  if (Platform.OS !== 'web' || typeof document === 'undefined') return;
  const add = (tag: string, attrs: Record<string, string>) => {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
    document.head.appendChild(el);
  };
  add('link', { rel: 'apple-touch-icon', href: '/apple-touch-icon.png' });
  add('link', { rel: 'icon', type: 'image/png', sizes: '192x192', href: '/icon-192.png' });
  add('meta', { name: 'apple-mobile-web-app-title', content: 'Monecont' });
  add('meta', { name: 'theme-color', content: C.bg });
}

/** Telas que abrem sem login. */
const PUBLIC = new Set(['onboarding', 'entrar', 'termos', 'privacidade', 'planos', 'nova-senha']);

/** Telas de fluxo (abertura, login, conflito) ficam sem o menu lateral, para não ter saída no meio. */
const NO_SIDEBAR = new Set(['onboarding', 'entrar', 'nova-senha', 'sincronizar']);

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
  const onboarded = useFinance((s) => s.profile.onboarded);
  // Computador: menu lateral fixo em todas as telas de quem já entrou (fora abertura, login e páginas públicas).
  const desk = useWindowDimensions().width >= WIDE_BREAKPOINT;
  const showSidebar = desk && onboarded && status !== 'signedOut' && !NO_SIDEBAR.has(first);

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
      <View style={{ flex: 1, flexDirection: 'row', backgroundColor: C.bg }}>
        {showSidebar ? <Sidebar /> : null}
        <View style={{ flex: 1 }}>
          <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: C.bg } }}>
            <Stack.Screen name="(tabs)" />
            <Stack.Screen name="onboarding" options={{ gestureEnabled: false }} />
          </Stack>
        </View>
      </View>
      <Confetti />
      <Celebrations />
    </ThemeProvider>
  );
}
