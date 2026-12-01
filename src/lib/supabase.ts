import 'react-native-url-polyfill/auto';

import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { AppState, Platform } from 'react-native';

/**
 * Conta Monecont (Supabase).
 * A URL e a chave publicável podem ficar no app: quem protege os dados é a regra do banco
 * (cada pessoa só lê e altera a própria linha, ver supabase/schema.sql).
 */
const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.EXPO_PUBLIC_SUPABASE_KEY;

/** Sem configuração (ex.: rodando local sem .env) o app funciona só no aparelho, como antes. */
export const CLOUD_ENABLED = !!url && !!key;

export const supabase: SupabaseClient | null = CLOUD_ENABLED
  ? createClient(url!, key!, {
      auth: {
        storage: AsyncStorage,
        autoRefreshToken: true,
        persistSession: true,
        // No site, o link do e-mail (confirmar cadastro, nova senha) volta com a sessão no endereço.
        detectSessionInUrl: Platform.OS === 'web',
      },
    })
  : null;

// No celular, renova o login só com o app aberto.
if (supabase && Platform.OS !== 'web') {
  AppState.addEventListener('change', (state) => {
    if (state === 'active') supabase.auth.startAutoRefresh();
    else supabase.auth.stopAutoRefresh();
  });
}

/** Endereço para onde os links do e-mail levam. */
export function siteUrl(path = ''): string {
  const origin = Platform.OS === 'web' && typeof window !== 'undefined' ? window.location.origin : 'https://monecont.vercel.app';
  return `${origin}${path}`;
}

/** Mensagens do Supabase em português. */
export function authErrorMessage(e: unknown): string {
  const msg = (e && typeof e === 'object' && 'message' in e ? String((e as { message: unknown }).message) : String(e)).toLowerCase();
  if (msg.startsWith('não deu para cancelar')) return (e as { message: string }).message;
  if (msg.includes('invalid login credentials')) return 'E-mail ou senha incorretos.';
  if (msg.includes('email not confirmed')) return 'Confirme seu e-mail antes de entrar. O link está na sua caixa de entrada (veja também o spam).';
  if (msg.includes('user already registered') || msg.includes('already been registered')) return 'Já existe uma conta com este e-mail. Toque em "Já tenho conta".';
  if (msg.includes('password should be') || msg.includes('weak password')) return 'Senha fraca. Use pelo menos 8 caracteres, misturando letras e números.';
  if (msg.includes('rate limit') || msg.includes('too many')) return 'Muitas tentativas seguidas. Espere alguns minutos e tente de novo.';
  if (msg.includes('invalid email') || msg.includes('unable to validate email')) return 'Este e-mail não parece válido.';
  if (msg.includes('network') || msg.includes('fetch')) return 'Sem conexão com a internet. Tente de novo.';
  return 'Algo deu errado. Tente de novo em instantes.';
}
