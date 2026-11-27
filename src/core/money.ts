import type { Cents } from './types';

const formatter = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/** 123456 → "R$ 1.234,56". Usa espaço comum (o Intl usa espaço inquebrável). */
export function formatBRL(cents: Cents, opts: { sign?: boolean } = {}): string {
  const text = formatter.format(Math.abs(cents) / 100).replace(/ /g, ' ');
  if (cents < 0) return `-${text}`;
  if (opts.sign && cents > 0) return `+${text}`;
  return text;
}

/** Versão curta para gráficos: 1234567 (R$ 12.345,67) → "12k"; 112000 → "1,1k". */
export function formatCompact(cents: Cents): string {
  const reais = cents / 100;
  const abs = Math.abs(reais);
  const sign = reais < 0 ? '-' : '';
  if (abs >= 1_000_000) return `${sign}${(abs / 1_000_000).toFixed(1).replace('.', ',')}M`;
  if (abs >= 10_000) return `${sign}${Math.round(abs / 1000)}k`;
  if (abs >= 1000) return `${sign}${(abs / 1000).toFixed(1).replace('.', ',')}k`;
  return `${sign}${Math.round(abs)}`;
}

/**
 * Converte texto de valor em centavos.
 * `decimal` diz qual é o separador decimal; em 'auto', o último separador seguido de 1–2 dígitos é o decimal.
 * Aceita "R$ 1.234,56", "-1234.56", "1.234", "(12,30)" (negativo contábil), "12,30 D" (débito).
 */
export function parseMoney(input: string, decimal: ',' | '.' | 'auto' = 'auto'): Cents | null {
  let s = input.trim();
  if (!s) return null;
  let negative = false;
  if (/^\(.*\)$/.test(s)) {
    negative = true;
    s = s.slice(1, -1);
  }
  if (/\s*[Dd]$/.test(s)) {
    negative = true;
    s = s.replace(/\s*[Dd]$/, '');
  } else if (/\s*[Cc]$/.test(s)) {
    s = s.replace(/\s*[Cc]$/, '');
  }
  s = s.replace(/R\$|\s/g, '');
  if (s.startsWith('-')) {
    negative = !negative;
    s = s.slice(1);
  } else if (s.startsWith('+')) {
    s = s.slice(1);
  }
  if (s.endsWith('-')) {
    negative = !negative;
    s = s.slice(0, -1);
  }
  if (!/^[\d.,]+$/.test(s)) return null;

  let dec = decimal;
  if (dec === 'auto') {
    const lastComma = s.lastIndexOf(',');
    const lastDot = s.lastIndexOf('.');
    const last = Math.max(lastComma, lastDot);
    if (last === -1) dec = ',';
    else {
      const after = s.length - last - 1;
      const sep = s[last] as ',' | '.';
      if (after >= 1 && after <= 2) dec = sep;
      else dec = sep === ',' ? '.' : ','; // "1.234" → milhar
    }
  }
  const thousands = dec === ',' ? '.' : ',';
  const cleaned = s.split(thousands).join('').replace(dec, '.');
  if (!/^\d*\.?\d*$/.test(cleaned) || cleaned === '.' || cleaned === '') return null;
  const value = Math.round(parseFloat(cleaned) * 100);
  if (!Number.isFinite(value)) return null;
  return negative ? -value : value;
}

/** Divide um total em N parcelas inteiras; o resto dos centavos vai para a primeira. */
export function splitInstallments(total: Cents, n: number): Cents[] {
  const base = Math.trunc(total / n);
  const rest = total - base * n;
  return Array.from({ length: n }, (_, i) => (i === 0 ? base + rest : base));
}

export function sum(values: Cents[]): Cents {
  return values.reduce((a, b) => a + b, 0);
}

export function pct(part: number, whole: number): number {
  if (!whole) return 0;
  return part / whole;
}
