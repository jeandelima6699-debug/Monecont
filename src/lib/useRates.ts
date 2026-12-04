import { useEffect, useState } from 'react';

import { FALLBACK_RATES, type Rates } from '@/core';

import { loadRates } from './rates';

/** Taxas do Banco Central para a tela (começa com as guardadas no app e troca quando chegam). */
export function useRates(): Rates {
  const [rates, setRates] = useState<Rates>(FALLBACK_RATES);
  useEffect(() => {
    let alive = true;
    void loadRates().then((r) => {
      if (alive) setRates(r);
    });
    return () => {
      alive = false;
    };
  }, []);
  return rates;
}
