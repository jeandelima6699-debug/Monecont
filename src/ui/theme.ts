/**
 * Identidade visual do Monecont: "Azul-profundo & Esmeralda".
 *
 * Escolhida por pesquisa de cor (ver PROJETO.md, seção de identidade):
 * - Azul é a cor mais associada a confiança em banco e a mais preferida; no Brasil,
 *   "estar no azul" é ter saldo positivo. Vira a base (fundos), puxada para o petróleo
 *   para não cair no azul-marinho genérico de banco.
 * - Verde é a segunda cor de confiança e significa crescimento: ação e progresso.
 * - Cores sóbrias passam mais confiança que neon; vermelho é a de menos confiança e,
 *   aqui, "no vermelho" = dívida. Coral só para alerta, sem drama.
 * - Sem roxo (divide opiniões) e sem marrom/amarelo-escuro (as menos preferidas).
 *   Âmbar só como sinal pontual de atenção.
 *
 * Papéis das chaves (nomes antigos mantidos para não mexer em todo o app):
 * - gold  = ação principal, progresso, XP (esmeralda)
 * - mint  = positivo, dinheiro entrando, deu certo (verde-água)
 * - amber = atenção, meio do caminho
 * - coral = alerta, atraso, mês negativo
 * - blue  = informação, faturas
 */
export const C = {
  bg: '#07161D',
  surface: '#0E202A',
  surface2: '#152B37',
  line: '#1C3441',
  lineStrong: '#284656',
  text: '#EAF3F6',
  muted: '#94AFBB',
  faint: '#6A8794',
  gold: '#3DDC97',
  goldInk: '#04261A',
  mint: '#5EE6CB',
  amber: '#F5B83D',
  coral: '#FF6F61',
  blue: '#6CB8FF',
  track: '#173039',
  /** Fundo do cartão de destaque (gradiente). */
  heroFrom: '#0F3D3F',
  heroTo: '#0E202A',
} as const;

/** Cor com transparência (para bordas e fundos suaves). */
export function alpha(hex: string, a: number): string {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

export const tint = {
  gold: alpha(C.gold, 0.14),
  mint: alpha(C.mint, 0.14),
  amber: alpha(C.amber, 0.15),
  coral: alpha(C.coral, 0.15),
  blue: alpha(C.blue, 0.15),
} as const;

export type Tone = keyof typeof tint;
export const toneColor: Record<Tone, string> = { gold: C.gold, mint: C.mint, amber: C.amber, coral: C.coral, blue: C.blue };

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
/** Largura a partir da qual a tela é tratada como computador (duas colunas no Início). */
export const WIDE_BREAKPOINT = 1000;
/** Largura máxima do conteúdo em telas que usam duas colunas no computador. */
export const WIDE_MAX_WIDTH = 1120;
/** Largura das telas comuns no computador: mais que o celular, sem linhas compridas demais. */
export const DESK_MAX_WIDTH = 820;
/** Largura máxima da barra de abas flutuante. */
export const TAB_BAR_MAX = 600;
/** Espaço no fim das telas para a barra de abas flutuante não cobrir o conteúdo. */
export const TAB_SPACE = 112;
