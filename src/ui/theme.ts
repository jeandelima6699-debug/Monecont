/**
 * Identidade visual do Monecont: "Ameixa & Lima".
 *
 * Fundo ameixa bem escuro (sério, noturno, nada de "azul de banco"), verde-lima elétrico
 * para ação e progresso, água-marinha para o que é positivo e rosa-coral para alerta.
 * As chaves antigas (gold, mint, coral) continuam com o mesmo papel:
 * - gold  = destaque / ação principal / progresso e XP (agora lima)
 * - mint  = positivo, dinheiro entrando, meta no caminho (agora água-marinha)
 * - coral = alerta, atraso, mês negativo (agora rosa-coral)
 */
export const C = {
  bg: '#120D1C',
  surface: '#1C1529',
  surface2: '#261D37',
  line: '#2B2241',
  lineStrong: '#3B2F58',
  text: '#F5F0FC',
  muted: '#A99DC3',
  faint: '#6E6290',
  gold: '#C8F55A',
  goldInk: '#16200A',
  mint: '#3FE0C5',
  coral: '#FF5E86',
  blue: '#8FA8FF',
  purple: '#C792FF',
  track: '#2D2443',
  /** Fundo do cartão de destaque (gradiente). */
  heroFrom: '#3A2466',
  heroTo: '#1C1529',
} as const;

export const tint = {
  gold: 'rgba(200,245,90,0.14)',
  mint: 'rgba(63,224,197,0.14)',
  coral: 'rgba(255,94,134,0.15)',
  blue: 'rgba(143,168,255,0.15)',
  purple: 'rgba(199,146,255,0.16)',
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
export const R = { sm: 10, md: 14, lg: 20, xl: 26, pill: 999 } as const;
export const MAX_WIDTH = 560;
/** Espaço no fim das telas para a barra de abas flutuante não cobrir o conteúdo. */
export const TAB_SPACE = 112;
