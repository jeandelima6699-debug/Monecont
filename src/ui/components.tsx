import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import type { ComponentProps, ReactNode } from 'react';
import { useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { formatBRL, parseMoney } from '@/core';
import { C, F, MAX_WIDTH, R, S, tint, toneColor, type Tone } from './theme';

export type IconName = ComponentProps<typeof Ionicons>['name'];

// ------------------------------------------------------------ Layout

export function Screen({
  children,
  title,
  subtitle,
  back,
  right,
  scroll = true,
}: {
  children: ReactNode;
  title?: string;
  subtitle?: string;
  back?: boolean;
  right?: ReactNode;
  scroll?: boolean;
}) {
  const header =
    title || back ? (
      <View style={styles.header}>
        {back && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Voltar"
            onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
            style={styles.backBtn}
            hitSlop={10}>
            <Ionicons name="chevron-back" size={22} color={C.text} />
          </Pressable>
        )}
        <View style={{ flex: 1 }}>
          {subtitle ? <T variant="muted">{subtitle}</T> : null}
          {title ? <T variant="title">{title}</T> : null}
        </View>
        {right}
      </View>
    ) : null;

  const body = (
    <View style={styles.content}>
      {header}
      {children}
    </View>
  );
  return (
    <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
      {scroll ? (
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          {body}
        </ScrollView>
      ) : (
        <View style={[styles.scroll, { flex: 1 }]}>{body}</View>
      )}
    </SafeAreaView>
  );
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
      <Pressable onPress={onPress} style={({ pressed }) => [...v, pressed && { opacity: 0.85 }]}>
        {children}
      </Pressable>
    );
  }
  return <View style={v}>{children}</View>;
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
  const fg = variant === 'primary' ? C.goldInk : variant === 'danger' ? C.coral : C.text;
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        styles.btn,
        variant === 'primary' && { backgroundColor: C.gold },
        variant !== 'primary' && { borderWidth: 1, borderColor: variant === 'danger' ? 'rgba(255,122,107,.5)' : C.lineStrong },
        (pressed || disabled) && { opacity: disabled ? 0.45 : 0.85 },
        style,
      ]}>
      {icon ? <Ionicons name={icon} size={16} color={fg} /> : null}
      <Text style={[styles.btnText, { color: fg }]}>{label}</Text>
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
        onPress={() => onChange(o.value)}
        accessibilityRole="button"
        accessibilityState={{ selected: on }}
        style={[styles.chip, on && { backgroundColor: tint.gold, borderColor: C.gold }]}>
        {o.icon ? <Ionicons name={o.icon} size={14} color={on ? C.gold : (o.color ?? C.muted)} /> : null}
        <Text style={[styles.chipText, on && { color: C.gold }]}>{o.label}</Text>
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
  scroll: { paddingHorizontal: S.lg, paddingTop: S.sm, paddingBottom: 48, alignItems: 'center' },
  content: { width: '100%', maxWidth: MAX_WIDTH, gap: S.md },
  header: { flexDirection: 'row', alignItems: 'center', gap: S.sm, marginBottom: S.xs, minHeight: 44 },
  backBtn: { width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: C.surface },
  card: { backgroundColor: C.surface, borderRadius: R.lg, padding: S.lg, gap: S.sm },
  cardInner: { backgroundColor: C.surface2, borderRadius: R.md, padding: S.md },
  cardInsight: { borderWidth: 1, borderColor: 'rgba(242,181,68,0.35)', backgroundColor: '#1A2536' },
  cardAlert: { borderWidth: 1, borderColor: 'rgba(255,122,107,0.45)' },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 3, borderRadius: R.pill, alignSelf: 'flex-start' },
  pillText: { fontFamily: F.bodySemi, fontSize: 11 },
  btn: { flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', paddingVertical: 13, paddingHorizontal: 16, borderRadius: R.md },
  btnText: { fontFamily: F.bodySemi, fontSize: 14 },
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
  check: { width: 20, height: 20, borderRadius: 6, borderWidth: 1.5, borderColor: '#3A5578', alignItems: 'center', justifyContent: 'center' },
});
