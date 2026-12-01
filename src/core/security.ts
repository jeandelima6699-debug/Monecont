/**
 * Regras de segurança do lado do app. O servidor (Supabase Auth e as funções) confere de novo:
 * aqui é para orientar a pessoa antes de enviar e para não seguir links estranhos.
 */

export const MIN_PASSWORD = 8;

/** Senhas que aparecem no topo das listas de vazamento. */
const COMMON = new Set([
  '12345678',
  '123456789',
  '1234567890',
  '87654321',
  'password',
  'password1',
  'senha123',
  'senha1234',
  'qwerty123',
  'abc12345',
  'abcd1234',
  'mudar123',
  'brasil123',
  'monecont',
  'monecont1',
  'monecont123',
  '11111111',
  '00000000',
]);

/** Devolve o que falta na senha, ou null se está boa. */
export function passwordProblem(password: string, email = ''): string | null {
  if (password.length < MIN_PASSWORD) return `Use pelo menos ${MIN_PASSWORD} caracteres.`;
  if (password.length > 72) return 'Use no máximo 72 caracteres.';
  if (!/[A-Za-zÀ-ÿ]/.test(password) || !/\d/.test(password)) return 'Misture letras e números.';
  const lower = password.toLowerCase();
  if (COMMON.has(lower) || /^(.)\1+$/.test(password)) return 'Essa senha é fácil de adivinhar. Escolha outra.';
  const user = email.split('@')[0]?.toLowerCase() ?? '';
  if (user.length >= 4 && lower.includes(user)) return 'Não use seu e-mail na senha.';
  return null;
}

/** Só abre pagamento em endereço https do Mercado Pago. */
export function isTrustedCheckoutUrl(url: string): boolean {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return false;
  }
  if (u.protocol !== 'https:') return false;
  const host = u.hostname.toLowerCase();
  return ['mercadopago.com.br', 'mercadopago.com', 'mercadolivre.com.br'].some((d) => host === d || host.endsWith(`.${d}`));
}
