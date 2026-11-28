/** Maiúsculas, sem acentos, só letras/números/espaço. */
export function normalizeText(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9 ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Padrões de parcela: "3/10", "03/10", "PARC 3/10", "PARCELA 3 DE 10". */
const INSTALLMENT_RE = /(?:PARC(?:ELA)?\.?\s*)?\b(\d{1,2})\s*(?:\/|\bDE\b)\s*(\d{1,2})\b/i;

export function detectInstallment(description: string): { number: number; total: number } | null {
  const m = description.match(INSTALLMENT_RE);
  if (!m) return null;
  const number = Number(m[1]);
  const total = Number(m[2]);
  // Evita confundir datas (ex.: 15/11) com parcelas.
  if (total < 2 || total > 48 || number < 1 || number > total) return null;
  return { number, total };
}

export function stripInstallment(description: string): string {
  return description
    .replace(INSTALLMENT_RE, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/\s*[-–—|:*]+$/, '')
    .trim();
}

/** Prefixos que os bancos colocam antes do nome do estabelecimento. */
const NOISE_PREFIXES = [
  'COMPRA CARTAO DEBITO',
  'COMPRA CARTAO CREDITO',
  'COMPRA CARTAO',
  'COMPRA NO DEBITO',
  'COMPRA NO CREDITO',
  'COMPRA DEBITO',
  'COMPRA CREDITO',
  'COMPRA',
  'DEBITO AUTOMATICO',
  'DEB AUTOMATICO',
  'DEB AUT',
  'PAGAMENTO DE PIX QR CODE',
  'PAGAMENTO DE PIX QR',
  'PAGAMENTO DE PIX',
  'PAGAMENTO PIX',
  'PIX QR CODE',
  'PIX QRCODE',
  'PIX DEVOLVIDO',
  'PIX ENVIADO',
  'PIX RECEBIDO',
  'PIX TRANSF',
  'TRANSFERENCIA PIX',
  'TRANSFERENCIA ENVIADA',
  'TRANSFERENCIA RECEBIDA',
  'PIX',
  'TED',
  'DOC',
  'SAQUE',
  'PAG BOLETO',
  'PAGAMENTO BOLETO',
  'PAGTO',
  'ELO',
  'VISA',
  'MASTERCARD',
  'MP',
  'PAG',
  'DEBITO',
  'DEB',
  'CREDITO',
];

/**
 * Chave do estabelecimento: usada para aprender categorias e detectar recorrências.
 * "COMPRA CARTAO DEB IFOOD *RESTAURANTE 12/11" → "IFOOD RESTAURANTE".
 */
export function merchantKey(description: string): string {
  let s = normalizeText(stripInstallment(description));
  // datas e números longos (códigos de autorização, CPF, etc.)
  s = s.replace(/\b\d{1,2} \d{1,2}( \d{2,4})?\b/g, ' ');
  s = s.replace(/\b\d{3,}\b/g, ' ');
  s = s.replace(/\s+/g, ' ').trim();
  let changed = true;
  while (changed) {
    changed = false;
    for (const p of NOISE_PREFIXES) {
      if (s === p) break;
      if (s.startsWith(p + ' ')) {
        s = s.slice(p.length + 1);
        changed = true;
        break;
      }
    }
  }
  // Números soltos (exceto no começo, como em "99 APP") costumam ser códigos ou datas.
  const tokens = s.split(' ').filter((t, i) => (t.length > 1 || /\d/.test(t)) && (i === 0 || !/^\d+$/.test(t)));
  return tokens.slice(0, 3).join(' ') || s;
}

/** Semelhança simples por palavras em comum (Jaccard). */
export function similarity(a: string, b: string): number {
  const ta = new Set(normalizeText(a).split(' ').filter(Boolean));
  const tb = new Set(normalizeText(b).split(' ').filter(Boolean));
  if (!ta.size || !tb.size) return 0;
  let inter = 0;
  for (const t of ta) if (tb.has(t)) inter++;
  return inter / (ta.size + tb.size - inter);
}

/** Nome bonito para exibir: "IFOOD RESTAURANTE" → "Ifood Restaurante". */
export function prettyName(key: string): string {
  return key
    .replace(/ (COM|COM BR|BR|LTDA|SA|ME|EIRELI)$/, '')
    .toLowerCase()
    .split(' ')
    .map((w) => (w.length <= 2 ? w : w[0].toUpperCase() + w.slice(1)))
    .join(' ');
}
