import { merchantKey, normalizeText } from './text';
import type { Category, CategoryRule, ID } from './types';

/** Ícones são nomes do conjunto Ionicons (@expo/vector-icons). */
export const DEFAULT_CATEGORIES: Category[] = [
  { id: 'moradia', name: 'Moradia', group: 'essencial', icon: 'home', color: '#6CA8FF', reference: 0.3 },
  { id: 'contas_casa', name: 'Contas da casa', group: 'essencial', icon: 'flash', color: '#F2B544', reference: 0.08 },
  { id: 'mercado', name: 'Mercado', group: 'essencial', icon: 'cart', color: '#4FD1A5', reference: 0.15 },
  { id: 'transporte', name: 'Transporte', group: 'essencial', icon: 'car', color: '#8BB8FF', reference: 0.12 },
  { id: 'saude', name: 'Saúde', group: 'essencial', icon: 'medkit', color: '#FF8FA3', reference: 0.08 },
  { id: 'educacao', name: 'Educação', group: 'essencial', icon: 'school', color: '#2DD4BF', reference: 0.1 },
  { id: 'telefone', name: 'Celular e internet', group: 'essencial', icon: 'wifi', color: '#5EC8E5', reference: 0.04 },
  { id: 'delivery', name: 'Delivery', group: 'estilo', icon: 'fast-food', color: '#FF7A6B', reference: 0.05 },
  { id: 'restaurantes', name: 'Restaurantes e bares', group: 'estilo', icon: 'restaurant', color: '#FFA26B', reference: 0.06 },
  { id: 'assinaturas', name: 'Assinaturas', group: 'estilo', icon: 'play-circle', color: '#F9A8D4', reference: 0.04 },
  { id: 'lazer', name: 'Lazer', group: 'estilo', icon: 'happy', color: '#FACC15', reference: 0.08 },
  { id: 'compras', name: 'Compras', group: 'estilo', icon: 'bag-handle', color: '#F59E0B', reference: 0.08 },
  { id: 'cuidados', name: 'Cuidados pessoais', group: 'estilo', icon: 'sparkles', color: '#F472B6', reference: 0.04 },
  { id: 'academia', name: 'Academia e esporte', group: 'estilo', icon: 'barbell', color: '#34D399', reference: 0.03 },
  { id: 'pets', name: 'Pets', group: 'estilo', icon: 'paw', color: '#A3E635', reference: 0.03 },
  { id: 'viagem', name: 'Viagem', group: 'estilo', icon: 'airplane', color: '#38BDF8', reference: 0.05 },
  { id: 'impostos', name: 'Impostos e taxas', group: 'essencial', icon: 'document-text', color: '#94A3B8', reference: 0.05 },
  { id: 'outros', name: 'Outros', group: 'estilo', icon: 'ellipsis-horizontal', color: '#8A9FBA' },
  { id: 'salario', name: 'Salário', group: 'renda', icon: 'briefcase', color: '#4FD1A5' },
  { id: 'renda_extra', name: 'Renda extra', group: 'renda', icon: 'trending-up', color: '#22C55E' },
  { id: 'fatura', name: 'Pagamento de fatura', group: 'movimentacao', icon: 'card', color: '#64748B' },
  { id: 'investimento', name: 'Aplicação / resgate', group: 'movimentacao', icon: 'stats-chart', color: '#64748B' },
  { id: 'transferencia', name: 'Transferência entre contas', group: 'movimentacao', icon: 'swap-horizontal', color: '#64748B' },
];

/**
 * Cores de categorias padrão que saíram da paleta (o roxo, em 30/11/2026).
 * Só troca quando a cor ainda é a antiga: se a pessoa escolheu outra, fica a dela.
 */
const RETIRED_COLORS: Record<ID, { from: string; to: string }> = {
  educacao: { from: '#B28BFF', to: '#2DD4BF' },
  assinaturas: { from: '#E879F9', to: '#F9A8D4' },
};

export function refreshCategoryColors<T extends { categories: Category[] }>(state: T): T {
  let changed = false;
  const categories = state.categories.map((c) => {
    const r = RETIRED_COLORS[c.id];
    if (!r || c.color.toUpperCase() !== r.from) return c;
    changed = true;
    return { ...c, color: r.to };
  });
  return changed ? { ...state, categories } : state;
}

/**
 * Dicionário de estabelecimentos comuns no Brasil.
 * A ordem importa: a primeira regra que bate vence.
 */
const KEYWORDS: [RegExp, ID][] = [
  [/\b(PAGAMENTO|PAGTO|PAG) (DE )?FATURA|\bFATURA (CARTAO|NUBANK|ITAU|INTER)|\bPGTO FATURA/, 'fatura'],
  // Pix por QR code para o Nubank costuma ser o pagamento da fatura do cartão.
  [/\bPIX QR( CODE)? NU PAGAMENTOS/, 'fatura'],
  [/\b(APLICACAO|RESGATE|CDB|TESOURO|POUPANCA|LCI|LCA|INVEST)/, 'investimento'],
  [/\b(SALARIO|PROVENTOS|FOLHA|PAGTO SAL|REMUNERACAO|ADIANTAMENTO SAL)/, 'salario'],
  [/\b(IFOOD|RAPPI|ZE DELIVERY|AIQFOME|JAMES DELIVERY|DELIVERY)/, 'delivery'],
  [/\b(UBER EATS)/, 'delivery'],
  [/\b(UBER|99 ?APP|99POP|99 TAXI|CABIFY|INDRIVE|99 TECNOLOGIA|99 TAXIS|METRO\b|BILHETE UNICO|SPTRANS|RIOCARD|ESTACIONAMENTO|SEM PARAR|CONECTCAR|VELOE|PEDAGIO)/, 'transporte'],
  [/\b(POSTO|SHELL|IPIRANGA|PETROBRAS|BR MANIA|COMBUSTIV|AUTO POSTO)/, 'transporte'],
  [/\b(NETFLIX|SPOTIFY|DISNEY|PRIME VIDEO|AMAZON PRIME|HBO|MAX COM\b|GLOBOPLAY|DEEZER|YOUTUBE|APPLE COM|ICLOUD|GOOGLE ONE|PARAMOUNT|CRUNCHYROLL|CHATGPT|OPENAI|CLAUDE)/, 'assinaturas'],
  [/\b(CARREFOUR|ASSAI|ATACADAO|PAO DE ACUCAR|EXTRA\b|SUPERMERCADO|MERCADO|HORTIFRUTI|SAMS CLUB|DIA BRASIL|ZAFFARI|SONDA|GUANABARA|BIG BOMPRECO|OXXO|ATACAREJO|ACOUGUE|PADARIA|PANIFICADORA)/, 'mercado'],
  [/\b(DROGASIL|DROGA RAIA|RAIA\b|PAGUE MENOS|DROGARIA|FARMACIA|PANVEL|UNIMED|AMIL|HAPVIDA|SULAMERICA|BRADESCO SAUDE|LABORATORIO|CLINICA|HOSPITAL|ODONTO|DENTISTA|FARMA\b|DROGA\w*|QUALIDOC|TELEMEDICINA)/, 'saude'],
  [/\b(ALUGUEL|CONDOMINIO|IMOBILIARIA|QUINTO ANDAR|QUINTOANDAR|FINANCIAMENTO HAB|PRESTACAO CASA)/, 'moradia'],
  [/\b(ENEL|CEMIG|COPEL|LIGHT|CPFL|COELBA|CELESC|EQUATORIAL|ENERGISA|NEOENERGIA|SABESP|CEDAE|COPASA|SANEPAR|EMBASA|COMGAS|NATURGY|ENERGIA|AGUA E ESGOTO|GAS\b)/, 'contas_casa'],
  [/\b(VIVO\b|CLARO\b|TIM\b|OI FIBRA|NET SERVICOS|SKY|ALGAR|DESKTOP|BRISANET|INTERNET|TELEFONICA)/, 'telefone'],
  [/\b(SMART ?FIT|BLUEFIT|ACADEMIA|BODYTECH|SELFIT|WELLHUB|GYMPASS|TOTALPASS|CENTAURO|DECATHLON)/, 'academia'],
  [/\b(ESCOLA|COLEGIO|FACULDADE|UNIVERSIDADE|CURSO|UDEMY|ALURA|COURSERA|MENSALIDADE|LIVRARIA)/, 'educacao'],
  [/\b(RESTAURANTE|LANCHONETE|BAR |BURGER|MCDONALDS|MC DONALDS|BK |BURGER KING|SUBWAY|OUTBACK|STARBUCKS|CAFE|PIZZARIA|SUSHI|CHURRASCARIA|HABIBS|SPOLETO|MADERO|COCO BAMBU|KFC|PIZZA HUT|ARCOS DOURADOS|BOBS|GIRAFFAS|CHINA IN BOX|HAMBURGUER\w*|LANCHES|GRILL|ESPETO\w*|REFEICOES|MILKYMOO|GLAZED|SORVET\w*|ACAI|DOCERIA|CONFEITARIA)/, 'restaurantes'],
  [/\b(CINEMA|CINEMARK|INGRESSO|SYMPLA|EVENTIM|TEATRO|SHOW|STEAM|PLAYSTATION|XBOX|NINTENDO|PARQUE)/, 'lazer'],
  [/\b(AMAZON|MERCADO ?LIVRE|MERCADOLIVRE|SHOPEE|SHEIN|ALIEXPRESS|MAGALU|MAGAZINE LUIZA|AMERICANAS|CASAS BAHIA|RENNER|RIACHUELO|C ?A MODAS|ZARA|INDITEX|HERING|FASHION|MODAS|NIKE|ADIDAS|NETSHOES|KABUM)/, 'compras'],
  [/\b(SALAO|BARBEARIA|CABELEIREIRO|BOTICARIO|NATURA|SEPHORA|ESTETICA|MANICURE)/, 'cuidados'],
  [/\b(PETZ|COBASI|PET ?SHOP|VETERINAR)/, 'pets'],
  [/\b(LATAM|GOL LINHAS|AZUL LINHAS|AIRBNB|BOOKING|HOTEL|POUSADA|DECOLAR|123 ?MILHAS|HURB)/, 'viagem'],
  [/\b(IPVA|IPTU|DETRAN|DARF|RECEITA FEDERAL|LICENCIAMENTO|MULTA|TARIFA|ANUIDADE|IOF|JUROS)/, 'impostos'],
];

export interface CategoryGuess {
  categoryId: ID;
  /** 1 = regra da própria pessoa; 0.8 = dicionário; 0.3 = palpite. */
  confidence: number;
}

/**
 * Ordem: regras aprendidas com a pessoa → dicionário → palpite pelo sinal do valor.
 */
export function categorize(description: string, amount: number, rules: CategoryRule[]): CategoryGuess {
  const key = merchantKey(description);
  const rule = rules.find((r) => r.matchKey === key);
  if (rule) return { categoryId: rule.categoryId, confidence: 1 };

  const text = normalizeText(description) + ' ';
  for (const [re, id] of KEYWORDS) {
    if (re.test(text)) {
      // Entradas com cara de despesa (estorno de iFood, por exemplo) continuam na categoria.
      if (amount > 0 && id === 'salario') return { categoryId: id, confidence: 0.9 };
      return { categoryId: id, confidence: 0.8 };
    }
  }
  if (amount > 0) return { categoryId: 'renda_extra', confidence: 0.3 };
  return { categoryId: 'outros', confidence: 0.3 };
}

/** Quando a pessoa corrige uma categoria, o app aprende para as próximas vezes. */
export function learnRule(rules: CategoryRule[], description: string, categoryId: ID): CategoryRule[] {
  const key = merchantKey(description);
  if (!key) return rules;
  const rest = rules.filter((r) => r.matchKey !== key);
  return [...rest, { matchKey: key, categoryId }];
}

export function categoryById(categories: Category[], id: ID): Category {
  return (
    categories.find((c) => c.id === id) ??
    categories.find((c) => c.id === 'outros') ??
    DEFAULT_CATEGORIES.find((c) => c.id === 'outros')!
  );
}

export function isMovement(categories: Category[], id: ID): boolean {
  return categoryById(categories, id).group === 'movimentacao';
}
