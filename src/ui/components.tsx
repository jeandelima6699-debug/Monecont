import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import * as Haptics from 'expo-haptics';
import type { ComponentProps, ReactNode } from 'react';
import { useEffect, useState } from 'react';
import {
  Animated,
  Easing,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
  type StyleProp,
  type TextInputProps,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, RadialGradient, Rect, Stop } from 'react-native-svg';

import { formatBRL, parseMoney } from '@/core';
import { webHaptic } from '@/lib/webHaptic';
import { alpha, C, DESK_MAX_WIDTH, F, MAX_WIDTH, R, S, TAB_SPACE, tint, toneColor, WIDE_BREAKPOINT, WIDE_MAX_WIDTH, type Tone } from './theme';

export type IconName = ComponentProps<typeof Ionicons>['name'];

// ------------------------------------------------------------ Layout

const ND = Platform.OS !== 'web';

/** Barra de rolagem fina na cor do app, sem fundo branco ao puxar a tela (só no site). */
if (Platform.OS === 'web' && typeof document !== 'undefined' && !document.getElementById('monecont-web-style')) {
  const st = document.createElement('style');
  st.id = 'monecont-web-style';
  st.textContent = [
    `html, body { background: ${C.bg}; overscroll-behavior-y: none; }`,
    `* { scrollbar-width: thin; scrollbar-color: ${C.lineStrong} transparent; -webkit-tap-highlight-color: transparent; }`,
    '::-webkit-scrollbar { width: 8px; height: 8px; }',
    '::-webkit-scrollbar-track { background: transparent; }',
    `::-webkit-scrollbar-thumb { background: ${C.lineStrong}; border-radius: 8px; border: 2px solid ${C.bg}; }`,
    `::-webkit-scrollbar-thumb:hover { background: ${C.faint}; }`,
    `::selection { background: ${alpha(C.gold, 0.35)}; }`,
  ].join('\n');
  document.head.appendChild(st);
}

/** Toque leve no celular (no site não faz nada). */
export function tap(kind: 'light' | 'success' = 'light') {
  if (Platform.OS === 'web') {
    // No site só os momentos de conquista vibram; toque comum vibrando em tudo cansa.
    if (kind === 'success') webHaptic('success');
    return;
  }
  if (kind === 'success') void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  else void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
}

export function Screen({
  children,
  title,
  subtitle,
  back,
  right,
  scroll = true,
  wide,
}: {
  children: ReactNode;
  /** Tela larga (computador): o conteúdo pode passar da largura de celular. */
  wide?: boolean;
  title?: string;
  subtitle?: string;
  back?: boolean;
  right?: ReactNode;
  scroll?: boolean;
}) {
  const scrollY = useState(() => new Animated.Value(0))[0];
  // Computador: coluna mais larga, mais respiro em cima e sem espaço para a barra de baixo (vira menu lateral).
  const desk = useWindowDimensions().width >= WIDE_BREAKPOINT;
  const maxWidth = wide ? WIDE_MAX_WIDTH : desk ? DESK_MAX_WIDTH : MAX_WIDTH;
  const enter = useState(() => new Animated.Value(0))[0];
  const [compact, setCompact] = useState(false);

  useEffect(() => {
    Animated.timing(enter, { toValue: 1, duration: 320, easing: Easing.out(Easing.cubic), useNativeDriver: ND }).start();
  }, [enter]);

  useEffect(() => {
    const id = scrollY.addListener(({ value }) => setCompact(value > 56));
    return () => scrollY.removeListener(id);
  }, [scrollY]);

  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/'));
  const backButton = (
    <Pressable accessibilityRole="button" accessibilityLabel="Voltar" onPress={goBack} style={styles.backBtn} hitSlop={10}>
      <Ionicons name="chevron-back" size={22} color={C.text} />
    </Pressable>
  );

  const header =
    title || back ? (
      <View style={styles.header}>
        {back && backButton}
        <View style={{ flex: 1 }}>
          {subtitle ? <T variant="muted">{subtitle}</T> : null}
          {title ? <T variant="title">{title}</T> : null}
        </View>
        {right}
      </View>
    ) : null;

  const body = (
    <Animated.View
      style={[
        styles.content,
        { maxWidth },
        { opacity: enter, transform: [{ translateY: enter.interpolate({ inputRange: [0, 1], outputRange: [14, 0] }) }] },
      ]}>
      {header}
      {children}
    </Animated.View>
  );

  // Barra fina com o título, que aparece quando a pessoa rola a tela.
  const barOpacity = scrollY.interpolate({ inputRange: [36, 72], outputRange: [0, 1], extrapolate: 'clamp' });
  const topBar = title ? (
    <Animated.View pointerEvents={compact ? 'auto' : 'none'} style={[styles.topBar, { opacity: barOpacity }]}>
      <View style={[styles.topBarInner, { maxWidth: maxWidth + S.lg * 2 }, desk && { paddingHorizontal: S.xl }]}>
        {back ? backButton : <View style={{ width: 4 }} />}
        <T variant="h3" numberOfLines={1} style={{ flex: 1 }}>
          {title}
        </T>
        {right}
      </View>
    </Animated.View>
  ) : null;

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
      {scroll ? (
        <Animated.ScrollView
          contentContainerStyle={[styles.scroll, desk && styles.scrollDesk]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={Platform.OS === 'web'}
          scrollEventThrottle={16}
          onScroll={Animated.event([{ nativeEvent: { contentOffset: { y: scrollY } } }], { useNativeDriver: false })}>
          {body}
        </Animated.ScrollView>
      ) : (
        <View style={[styles.scroll, desk && styles.scrollDesk, { flex: 1 }]}>{body}</View>
      )}
      {topBar}
    </SafeAreaView>
  );
}

/** Encolhe um pouco ao tocar e volta com mola: botões e cartões parecem físicos. */
function useSpringPress(to = 0.97) {
  const scale = useState(() => new Animated.Value(1))[0];
  const pressIn = () => Animated.spring(scale, { toValue: to, useNativeDriver: ND, speed: 50, bounciness: 0 }).start();
  const pressOut = () => Animated.spring(scale, { toValue: 1, useNativeDriver: ND, speed: 20, bounciness: 10 }).start();
  return { scale, pressIn, pressOut };
}

export function Card({
  children,
  style,
  variant = 'default',
  onPress,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  variant?: 'default' | 'inner' | 'insight' | 'alert';
  onPress?: () => void;
}) {
  const v = [
    styles.card,
    variant === 'inner' && styles.cardInner,
    variant === 'insight' && styles.cardInsight,
    variant === 'alert' && styles.cardAlert,
    style,
  ];
  if (onPress) {
    return (
      <PressableCard style={v} onPress={onPress}>
        {children}
      </PressableCard>
    );
  }
  return <View style={v}>{children}</View>;
}

// Props que dizem onde o cartão fica na linha. Vão para o Pressable de fora;
// sem isso um cartão tocável com flex: 1 encolhia até o tamanho do texto.
const OUTER_KEYS = [
  'flex', 'flexGrow', 'flexShrink', 'flexBasis', 'width', 'minWidth', 'maxWidth',
  'alignSelf', 'margin', 'marginTop', 'marginBottom', 'marginLeft', 'marginRight',
  'marginHorizontal', 'marginVertical',
] as const;

function PressableCard({ style, onPress, children }: { style: StyleProp<ViewStyle>; onPress: () => void; children: ReactNode }) {
  const { scale, pressIn, pressOut } = useSpringPress(0.98);
  const flat = StyleSheet.flatten(style) ?? {};
  const outer: ViewStyle = {};
  const inner: ViewStyle = { ...flat };
  for (const k of OUTER_KEYS) {
    if (flat[k] !== undefined) {
      (outer as Record<string, unknown>)[k] = flat[k];
      delete (inner as Record<string, unknown>)[k];
    }
  }
  return (
    <Pressable accessibilityRole="button" onPress={onPress} onPressIn={pressIn} onPressOut={pressOut} style={outer}>
      <Animated.View style={[inner, { flexGrow: 1, transform: [{ scale }] }]}>{children}</Animated.View>
    </Pressable>
  );
}

/**
 * Cartão de destaque: gradiente ameixa com um brilho no canto.
 * Para o número principal da tela (livre para gastar).
 */
export function HeroCard({ children, style, glow = C.gold }: { children: ReactNode; style?: StyleProp<ViewStyle>; glow?: string }) {
  return (
    <View style={[styles.hero, style]}>
      <Svg style={StyleSheet.absoluteFill} width="100%" height="100%" preserveAspectRatio="none">
        <Defs>
          <LinearGradient id="heroBg" x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor={C.heroFrom} />
            <Stop offset="1" stopColor={C.heroTo} />
          </LinearGradient>
          <RadialGradient id="heroGlow" cx="0.95" cy="0" r="0.75">
            <Stop offset="0" stopColor={glow} stopOpacity="0.26" />
            <Stop offset="1" stopColor={glow} stopOpacity="0" />
          </RadialGradient>
        </Defs>
        <Rect x="0" y="0" width="100%" height="100%" fill="url(#heroBg)" />
        <Rect x="0" y="0" width="100%" height="100%" fill="url(#heroGlow)" />
      </Svg>
      {children}
    </View>
  );
}


export function Row({ children, style, gap = S.sm }: { children: ReactNode; style?: StyleProp<ViewStyle>; gap?: number }) {
  return <View style={[{ flexDirection: 'row', alignItems: 'center', gap }, style]}>{children}</View>;
}

export function Spread({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: S.sm }, style]}>{children}</View>;
}

// ------------------------------------------------------------ Texto

type Variant = 'title' | 'h2' | 'h3' | 'body' | 'bodyStrong' | 'muted' | 'small' | 'money' | 'moneyBig' | 'label';

export function T({
  children,
  variant = 'body',
  color,
  style,
  numberOfLines,
  onPress,
}: {
  children: ReactNode;
  variant?: Variant;
  color?: string;
  style?: StyleProp<TextStyle>;
  numberOfLines?: number;
  /** Texto que funciona como link dentro de uma frase. */
  onPress?: () => void;
}) {
  return (
    <Text
      numberOfLines={numberOfLines}
      onPress={onPress}
      accessibilityRole={onPress ? 'link' : undefined}
      style={[text[variant], color ? { color } : null, style]}>
      {children}
    </Text>
  );
}

export function Money({
  value,
  big,
  sign,
  color,
  style,
}: {
  value: number;
  big?: boolean;
  sign?: boolean;
  color?: string;
  style?: StyleProp<TextStyle>;
}) {
  const full = formatBRL(value, { sign });
  if (!big) return <T variant="money" color={color} style={style}>{full}</T>;
  const [int, dec] = full.split(',');
  return (
    <Text style={[text.moneyBig, color ? { color } : null, style]}>
      {int}
      <Text style={{ fontSize: 16, color: C.muted }}>,{dec}</Text>
    </Text>
  );
}

// ------------------------------------------------------------ Elementos

export function Pill({ children, tone = 'gold', icon }: { children: ReactNode; tone?: Tone; icon?: IconName }) {
  return (
    <View style={[styles.pill, { backgroundColor: tint[tone] }]}>
      {icon ? <Ionicons name={icon} size={11} color={toneColor[tone]} /> : null}
      <Text style={[styles.pillText, { color: toneColor[tone] }]}>{children}</Text>
    </View>
  );
}

export function Bar({ value, color = C.mint, height = 8, style }: { value: number; color?: string; height?: number; style?: StyleProp<ViewStyle> }) {
  const pct = Math.max(0, Math.min(1, value)) * 100;
  return (
    <View style={[{ height, borderRadius: R.pill, backgroundColor: C.track, overflow: 'hidden' }, style]}>
      <View style={{ width: `${pct}%`, height: '100%', borderRadius: R.pill, backgroundColor: color }} />
    </View>
  );
}

/** Barra dividida em partes coloridas (distribuição, carteira). */
export function StackBar({ parts, height = 12 }: { parts: { value: number; color: string }[]; height?: number }) {
  const total = parts.reduce((a, p) => a + Math.max(0, p.value), 0) || 1;
  return (
    <View style={{ flexDirection: 'row', height, borderRadius: R.pill, overflow: 'hidden', gap: 2 }}>
      {parts.map((p, i) => (
        <View key={i} style={{ flex: Math.max(0, p.value) / total, backgroundColor: p.color }} />
      ))}
    </View>
  );
}

export function Button({
  label,
  onPress,
  variant = 'primary',
  icon,
  disabled,
  style,
}: {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'ghost' | 'danger';
  icon?: IconName;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const { scale, pressIn, pressOut } = useSpringPress(0.96);
  const fg = variant === 'primary' ? C.goldInk : variant === 'danger' ? C.coral : C.text;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled }}
      onPress={() => {
        if (variant === 'primary') tap();
        onPress();
      }}
      onPressIn={pressIn}
      onPressOut={pressOut}
      disabled={disabled}
      style={style}>
      <Animated.View
        style={[
          styles.btn,
          variant === 'primary' && styles.btnPrimary,
          variant === 'ghost' && styles.btnGhost,
          variant === 'danger' && styles.btnDanger,
          disabled && { opacity: 0.4 },
          { transform: [{ scale }] },
        ]}>
        {icon ? <Ionicons name={icon} size={17} color={fg} /> : null}
        <Text style={[styles.btnText, { color: fg }]}>{label}</Text>
      </Animated.View>
    </Pressable>
  );
}

export function IconBadge({ icon, color, size = 32 }: { icon: IconName; color: string; size?: number }) {
  return (
    <View style={{ width: size, height: size, borderRadius: size * 0.3, backgroundColor: color + '26', alignItems: 'center', justifyContent: 'center' }}>
      <Ionicons name={icon} size={size * 0.5} color={color} />
    </View>
  );
}

export function SectionHeader({ title, action, onAction }: { title: string; action?: string; onAction?: () => void }) {
  return (
    <Spread style={{ marginTop: S.sm }}>
      <T variant="h3">{title}</T>
      {action ? (
        <Pressable onPress={onAction} hitSlop={8}>
          <T variant="small" color={C.gold}>{action}</T>
        </Pressable>
      ) : null}
    </Spread>
  );
}

export function ListRow({
  icon,
  leading,
  iconColor = C.blue,
  title,
  subtitle,
  right,
  onPress,
  last,
}: {
  icon?: IconName;
  /** Elemento à esquerda no lugar do ícone (ex.: selo do banco). */
  leading?: ReactNode;
  iconColor?: string;
  title: ReactNode;
  subtitle?: ReactNode;
  right?: ReactNode;
  onPress?: () => void;
  last?: boolean;
}) {
  const inner = (
    <View style={[styles.listRow, !last && styles.listRowBorder]}>
      {leading ?? (icon ? <IconBadge icon={icon} color={iconColor} size={30} /> : null)}
      <View style={{ flex: 1, minWidth: 0 }}>
        {typeof title === 'string' ? <T variant="bodyStrong" numberOfLines={1}>{title}</T> : title}
        {subtitle ? (typeof subtitle === 'string' ? <T variant="small" numberOfLines={1}>{subtitle}</T> : subtitle) : null}
      </View>
      {right}
    </View>
  );
  return onPress ? (
    <Pressable onPress={onPress} style={({ pressed }) => pressed && { opacity: 0.7 }}>
      {inner}
    </Pressable>
  ) : (
    inner
  );
}

export function Empty({ icon, title, body, action, onAction }: { icon: IconName; title: string; body: string; action?: string; onAction?: () => void }) {
  return (
    <Card style={{ alignItems: 'center', gap: S.sm, paddingVertical: S.xxl }}>
      <IconBadge icon={icon} color={C.gold} size={44} />
      <T variant="h3" style={{ textAlign: 'center' }}>{title}</T>
      <T variant="muted" style={{ textAlign: 'center', maxWidth: 300 }}>{body}</T>
      {action && onAction ? <Button label={action} onPress={onAction} style={{ marginTop: S.sm, alignSelf: 'stretch' }} /> : null}
    </Card>
  );
}

// ------------------------------------------------------------ Formulário

export function Field({ label, hint, ...props }: TextInputProps & { label: string; hint?: string }) {
  return (
    <View style={{ gap: 6 }}>
      <T variant="label">{label}</T>
      <TextInput placeholderTextColor={C.faint} {...props} style={[styles.input, props.style]} />
      {hint ? <T variant="small">{hint}</T> : null}
    </View>
  );
}

/** Campo de valor em reais. Guarda o texto e devolve centavos (sempre positivo). */
export function MoneyField({
  label,
  value,
  onChange,
  autoFocus,
  big,
}: {
  label: string;
  value: number;
  onChange: (cents: number) => void;
  autoFocus?: boolean;
  big?: boolean;
}) {
  const [textValue, setText] = useState(value ? formatBRL(value).replace('R$ ', '') : '');
  return (
    <View style={{ gap: 6 }}>
      <T variant="label">{label}</T>
      <View style={[styles.input, { flexDirection: 'row', alignItems: 'center', gap: 6 }, big && { paddingVertical: 14 }]}>
        <Text style={{ color: C.muted, fontFamily: F.mono, fontSize: big ? 22 : 15 }}>R$</Text>
        <TextInput
          value={textValue}
          autoFocus={autoFocus}
          keyboardType="decimal-pad"
          placeholder="0,00"
          placeholderTextColor={C.faint}
          onChangeText={(t) => {
            setText(t);
            const v = parseMoney(t, ',');
            onChange(v === null ? 0 : Math.abs(v));
          }}
          style={[{ flex: 1, minWidth: 0, color: C.text, fontFamily: F.monoBold, fontSize: big ? 26 : 16, padding: 0 }, WEB_NO_OUTLINE]}
        />
      </View>
    </View>
  );
}

export function Chips<V extends string | number>({
  options,
  value,
  onChange,
  wrap = true,
}: {
  options: { value: V; label: string; icon?: IconName; color?: string }[];
  value: V | undefined;
  onChange: (v: V) => void;
  wrap?: boolean;
}) {
  const content = options.map((o) => {
    const on = o.value === value;
    return (
      <Pressable
        key={String(o.value)}
        onPress={() => {
          tap();
          onChange(o.value);
        }}
        accessibilityRole="button"
        accessibilityState={{ selected: on }}
        style={({ pressed }) => [styles.chip, on && { backgroundColor: C.gold, borderColor: C.gold }, pressed && !on && { backgroundColor: C.lineStrong }]}>
        {o.icon ? <Ionicons name={o.icon} size={14} color={on ? C.goldInk : (o.color ?? C.muted)} /> : null}
        <Text style={[styles.chipText, on && { color: C.goldInk, fontFamily: F.bodySemi }]}>{o.label}</Text>
      </Pressable>
    );
  });
  if (wrap) return <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{content}</View>;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
      {content}
    </ScrollView>
  );
}

export function Check({ on }: { on: boolean }) {
  return (
    <View style={[styles.check, on ? { backgroundColor: C.mint, borderColor: C.mint } : null]}>
      {on ? <Ionicons name="checkmark" size={13} color={C.bg} /> : null}
    </View>
  );
}

// ------------------------------------------------------------ Estilos

/** Tira o contorno de foco do navegador dentro do campo (o contorno fica no container). */
const WEB_NO_OUTLINE = { outlineStyle: 'none' } as unknown as TextStyle;

const text = StyleSheet.create({
  title: { fontFamily: F.display, fontSize: 24, color: C.text, letterSpacing: -0.3 },
  h2: { fontFamily: F.display, fontSize: 19, color: C.text },
  h3: { fontFamily: F.displaySemi, fontSize: 15, color: C.text },
  body: { fontFamily: F.body, fontSize: 14, color: C.text, lineHeight: 20 },
  bodyStrong: { fontFamily: F.bodySemi, fontSize: 14, color: C.text },
  muted: { fontFamily: F.body, fontSize: 13, color: C.muted, lineHeight: 19 },
  small: { fontFamily: F.body, fontSize: 12, color: C.muted, lineHeight: 16 },
  label: { fontFamily: F.bodySemi, fontSize: 12, color: C.muted, letterSpacing: 0.4, textTransform: 'uppercase' },
  money: { fontFamily: F.mono, fontSize: 14, color: C.text, fontVariant: ['tabular-nums'] },
  moneyBig: { fontFamily: F.monoBold, fontSize: 30, color: C.text, letterSpacing: -0.5, fontVariant: ['tabular-nums'] },
});

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: C.bg },
  scroll: { paddingHorizontal: S.lg, paddingTop: S.sm, paddingBottom: TAB_SPACE, alignItems: 'center' },
  scrollDesk: { paddingHorizontal: S.xxl * 1.5, paddingTop: S.xxl, paddingBottom: S.xxl * 2 },
  content: { width: '100%', maxWidth: MAX_WIDTH, gap: S.md },
  header: { flexDirection: 'row', alignItems: 'center', gap: S.sm, marginBottom: S.xs, minHeight: 44 },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.line,
  },
  topBar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    alignItems: 'center',
    backgroundColor: C.bg,
    borderBottomWidth: 1,
    borderBottomColor: C.line,
  },
  topBarInner: {
    width: '100%',
    maxWidth: MAX_WIDTH + S.lg * 2,
    flexDirection: 'row',
    alignItems: 'center',
    gap: S.sm,
    paddingHorizontal: S.lg,
    paddingVertical: 8,
  },
  card: { backgroundColor: C.surface, borderRadius: R.lg, padding: S.lg, gap: S.sm, borderWidth: 1, borderColor: C.line },
  cardInner: { backgroundColor: C.surface2, borderRadius: R.md, padding: S.md, borderColor: 'transparent' },
  cardInsight: { borderWidth: 1, borderColor: alpha(C.gold, 0.35), backgroundColor: '#0F2A2C' },
  cardAlert: { borderWidth: 1, borderColor: alpha(C.coral, 0.5) },
  hero: { borderRadius: R.xl, padding: S.xl, gap: S.sm, overflow: 'hidden', borderWidth: 1, borderColor: alpha(C.gold, 0.22) },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 3, borderRadius: R.pill, alignSelf: 'flex-start' },
  pillText: { fontFamily: F.bodySemi, fontSize: 11 },
  btn: { flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', minHeight: 50, paddingHorizontal: 18, borderRadius: R.pill },
  btnPrimary: {
    backgroundColor: C.gold,
    shadowColor: C.gold,
    shadowOpacity: 0.35,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 4 },
    elevation: 4,
  },
  btnGhost: { backgroundColor: C.surface2, borderWidth: 1, borderColor: C.lineStrong },
  btnDanger: { backgroundColor: tint.coral, borderWidth: 1, borderColor: alpha(C.coral, 0.45) },
  btnText: { fontFamily: F.bodySemi, fontSize: 15, letterSpacing: 0.1 },
  listRow: { flexDirection: 'row', alignItems: 'center', gap: S.md, paddingVertical: 10 },
  listRowBorder: { borderBottomWidth: 1, borderBottomColor: C.line },
  input: {
    backgroundColor: C.surface2,
    borderRadius: R.md,
    borderWidth: 1,
    borderColor: C.lineStrong,
    paddingHorizontal: 14,
    paddingVertical: 11,
    color: C.text,
    fontFamily: F.body,
    fontSize: 15,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: R.pill,
    borderWidth: 1,
    borderColor: C.lineStrong,
    backgroundColor: C.surface2,
  },
  chipText: { fontFamily: F.bodyMedium, fontSize: 13, color: C.text },
  check: { width: 20, height: 20, borderRadius: 6, borderWidth: 1.5, borderColor: C.faint, alignItems: 'center', justifyContent: 'center' },
});
