import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';

import { validInviteCode } from '@/core';
import { supabase } from '@/lib/supabase';

/** Convite de amigo: o link traz ?convite=código; guardamos até a conta ser criada. */
const KEY = 'monecont-convite';

/** Lê o código do endereço (no site) e guarda. Chamar uma vez ao abrir o app. */
export async function captureInviteFromUrl(): Promise<void> {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return;
  const code = validInviteCode(new URLSearchParams(window.location.search).get('convite'));
  if (code) await AsyncStorage.setItem(KEY, code);
}

export async function pendingInvite(): Promise<string | null> {
  return validInviteCode(await AsyncStorage.getItem(KEY));
}

export async function clearInvite(): Promise<void> {
  await AsyncStorage.removeItem(KEY);
}

/** Amigos que criaram a conta com o seu convite e confirmaram o e-mail. `null` se não deu para saber. */
export async function referralCount(): Promise<number | null> {
  if (!supabase) return null;
  const { data, error } = await supabase.rpc('referral_count');
  if (error) return null;
  return typeof data === 'number' ? data : Number(data) || 0;
}
