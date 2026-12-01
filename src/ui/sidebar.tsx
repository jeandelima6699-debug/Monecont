import { Ionicons } from '@expo/vector-icons';
import { router, usePathname, type Href } from 'expo-router';
import { Pressable, ScrollView, View } from 'react-native';

import { useOverview } from '@/store/derived';
import { useFinance } from '@/store/useFinance';

import { tap, T, type IconName } from './components';
import { alpha, C, F, S } from './theme';

/** Largura do menu lateral no computador. */
export const SIDEBAR_WIDTH = 248;

const MAIN: { title: string; icon: IconName; iconOn: IconName; href: Href; path: string }[] = [
  { title: 'Início', icon: 'home-outline', iconOn: 'home', href: '/', path: '/' },
  { title: 'Futuro', icon: 'calendar-outline', iconOn: 'calendar', href: '/futuro', path: '/futuro' },
  { title: 'Metas', icon: 'flag-outline', iconOn: 'flag', href: '/metas', path: '/metas' },
  { title: 'Consultor', icon: 'sparkles-outline', iconOn: 'sparkles', href: '/consultor', path: '/consultor' },
];

const SHORTCUTS: { title: string; icon: IconName; href: Href; path: string }[] = [
  { title: 'Contas a pagar', icon: 'receipt-outline', href: '/contas', path: '/contas' },
  { title: 'Cartões', icon: 'card-outline', href: '/cartoes', path: '/cartoes' },
  { title: 'Extrato', icon: 'list-outline', href: '/extrato', path: '/extrato' },
  { title: 'Fixas', icon: 'repeat-outline', href: '/fixas', path: '/fixas' },
  { title: 'Subir seu score', icon: 'speedometer-outline', href: '/score', path: '/score' },
];

/**
 * Menu lateral do computador (a partir de 1.000 px), fixo em todas as telas do app.
 * No celular continua a barra de abas embaixo.
 */
export function Sidebar() {
  const o = useOverview();
  const name = useFinance((s) => s.profile.name);
  const pathname = usePathname();

  // As abas trocam no lugar; as outras telas entram por cima e o "voltar" continua funcionando.
  const goTab = (href: Href, active: boolean) => {
    tap();
    if (!active) router.navigate(href);
  };
  const open = (href: Href, active: boolean) => {
    tap();
    if (!active) router.push(href);
  };

  return (
    <View style={{ width: SIDEBAR_WIDTH, backgroundColor: C.surface, borderRightWidth: 1, borderRightColor: C.line }}>
      <ScrollView contentContainerStyle={{ padding: S.lg, gap: S.lg, flexGrow: 1 }}>
        <Pressable accessibilityRole="link" accessibilityLabel="Início" onPress={() => goTab('/', pathname === '/')}>
          <T variant="title" style={{ fontSize: 26, letterSpacing: -0.6 }}>
            Mone
            <T variant="title" color={C.gold} style={{ fontSize: 26 }}>
              cont
            </T>
          </T>
        </Pressable>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Lançar gasto ou receita"
          onPress={() => goTab('/lancar', pathname === '/lancar')}
          style={({ hovered, pressed }) => ({
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 8,
            height: 46,
            borderRadius: 14,
            backgroundColor: C.gold,
            opacity: pressed ? 0.85 : 1,
            transform: [{ translateY: hovered ? -1 : 0 }],
            shadowColor: C.gold,
            shadowOpacity: hovered ? 0.45 : 0.3,
            shadowRadius: 14,
            shadowOffset: { width: 0, height: 4 },
          })}>
          <Ionicons name="add" size={22} color={C.goldInk} />
          <T variant="bodyStrong" color={C.goldInk} style={{ fontSize: 15 }}>
            Lançar
          </T>
        </Pressable>

        <View style={{ gap: 4 }}>
          {MAIN.map((m) => {
            const active = pathname === m.path;
            return <Item key={m.path} icon={active ? m.iconOn : m.icon} title={m.title} active={active} onPress={() => goTab(m.href, active)} />;
          })}
        </View>

        <View style={{ gap: 4 }}>
          <T variant="label" style={{ paddingHorizontal: 12, marginBottom: 2, fontSize: 11 }}>
            Atalhos
          </T>
          {SHORTCUTS.map((s) => {
            const active = pathname === s.path;
            return <Item key={s.path} icon={s.icon} title={s.title} small active={active} onPress={() => open(s.href, active)} />;
          })}
        </View>

        <View style={{ flex: 1 }} />

        <View style={{ gap: 4, borderTopWidth: 1, borderTopColor: C.line, paddingTop: S.md }}>
          <Item
            icon="person-circle-outline"
            title={name || 'Seu perfil'}
            small
            active={pathname === '/perfil'}
            right={
              <View style={{ paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, backgroundColor: alpha(C.gold, 0.14) }}>
                <T variant="small" color={C.gold} style={{ fontFamily: F.bodySemi, fontSize: 11 }}>{`Nv ${o.level.level}`}</T>
              </View>
            }
            onPress={() => open('/perfil', pathname === '/perfil')}
          />
          <Item icon="settings-outline" title="Ajustes" small active={pathname === '/ajustes'} onPress={() => open('/ajustes', pathname === '/ajustes')} />
        </View>
      </ScrollView>
    </View>
  );
}

function Item({
  icon,
  title,
  active,
  small,
  right,
  onPress,
}: {
  icon: IconName;
  title: string;
  active?: boolean;
  small?: boolean;
  right?: React.ReactNode;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityState={{ selected: !!active }}
      onPress={onPress}
      style={({ hovered }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        paddingHorizontal: 12,
        height: small ? 38 : 44,
        borderRadius: 12,
        backgroundColor: active ? alpha(C.gold, 0.12) : hovered ? alpha(C.text, 0.05) : 'transparent',
      })}>
      {active ? <View style={{ position: 'absolute', left: 0, top: 10, bottom: 10, width: 3, borderRadius: 2, backgroundColor: C.gold }} /> : null}
      <Ionicons name={icon} size={small ? 18 : 20} color={active ? C.gold : C.muted} />
      <T variant={small ? 'body' : 'bodyStrong'} color={active ? C.gold : small ? C.muted : C.text} numberOfLines={1} style={{ flex: 1, fontSize: small ? 13 : 15 }}>
        {title}
      </T>
      {right}
    </Pressable>
  );
}
