import AsyncStorage from '@react-native-async-storage/async-storage';

import { FALLBACK_RATES, parseSgs, today, type Rates } from '@/core';

/**
 * Taxas do Banco Central (API SGS, pública e sem chave).
 * Guardadas no aparelho por um dia; sem internet, usa a última que deu certo ou as do app.
 */
const KEY = 'monecont-taxas';
const SERIES = { cdiYear: 4389, selicYear: 432, trMonth: 226 } as const;

async function serie(code: number) {
  const res = await fetch(`https://api.bcb.gov.br/dados/serie/bcdata.sgs.${code}/dados/ultimos/1?formato=json`);
  if (!res.ok) throw new Error(`BCB ${code}: ${res.status}`);
  const parsed = parseSgs(await res.json());
  if (!parsed) throw new Error(`BCB ${code}: resposta inesperada`);
  return parsed;
}

export async function loadRates(): Promise<Rates> {
  let cached: (Rates & { fetchedOn?: string }) | null = null;
  try {
    const raw = await AsyncStorage.getItem(KEY);
    cached = raw ? JSON.parse(raw) : null;
  } catch {
    cached = null;
  }
  if (cached?.fetchedOn === today()) return cached;

  try {
    const [cdi, selic, tr] = await Promise.all([serie(SERIES.cdiYear), serie(SERIES.selicYear), serie(SERIES.trMonth)]);
    const rates: Rates = { cdiYear: cdi.value, selicYear: selic.value, trMonth: tr.value, date: cdi.date, live: true };
    await AsyncStorage.setItem(KEY, JSON.stringify({ ...rates, fetchedOn: today() })).catch(() => undefined);
    return rates;
  } catch {
    return cached ? { ...cached, live: false } : FALLBACK_RATES;
  }
}
