/**
 * Identidade visual do Monecont (a mesma do protótipo).
 * Azul-noite como base, dourado para progresso/XP, menta para positivo, coral para alerta.
 */
export const C = {
  bg: '#0D1828',
  surface: '#15243A',
  surface2: '#1C2F4A',
  line: '#20344F',
  lineStrong: '#2A4266',
  text: '#E9EFF7',
  muted: '#8A9FBA',
  faint: '#5B6F8C',
  gold: '#F2B544',
  goldInk: '#1A1406',
  mint: '#4FD1A5',
  coral: '#FF7A6B',
  blue: '#6CA8FF',
  purple: '#B28BFF',
  track: '#24395A',
} as const;

export const tint = {
  gold: 'rgba(242,181,68,0.15)',
  mint: 'rgba(79,209,165,0.14)',
  coral: 'rgba(255,122,107,0.15)',
  blue: 'rgba(108,168,255,0.15)',
  purple: 'rgba(178,139,255,0.15)',
} as const;

export type Tone = keyof typeof tint;
export const toneColor: Record<Tone, string> = { gold: C.gold, mint: C.mint, coral: C.coral, blue: C.blue, purple: C.purple };

export const F = {
  display: 'Sora_700Bold',
  displayHeavy: 'Sora_800ExtraBold',
  displaySemi: 'Sora_600SemiBold',
  body: 'Inter_400Regular',
  bodyMedium: 'Inter_500Medium',
  bodySemi: 'Inter_600SemiBold',
  mono: 'JetBrainsMono_500Medium',
  monoBold: 'JetBrainsMono_700Bold',
} as const;

export const S = { xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 28 } as const;
export const R = { sm: 8, md: 12, lg: 16, xl: 20, pill: 999 } as const;
export const MAX_WIDTH = 560;
