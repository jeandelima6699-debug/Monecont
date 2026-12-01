/**
 * Texto de um PDF no navegador, com o pdf.js servido em /pdfjs (copiado no postinstall).
 * O arquivo é lido no próprio navegador: nada é enviado para servidores.
 */
import { PdfPasswordError } from './pdfPassword';

export { PdfPasswordError };

export const PDF_SUPPORTED = true;

interface TextItem {
  str: string;
  transform: number[];
  width: number;
}
interface PdfJs {
  GlobalWorkerOptions: { workerSrc: string };
  getDocument(src: { data: Uint8Array; password?: string; isEvalSupported?: boolean }): {
    promise: Promise<{
      numPages: number;
      getPage(n: number): Promise<{ getTextContent(): Promise<{ items: (TextItem | { type: string })[] }> }>;
    }>;
    destroy(): Promise<void>;
  };
}

let loading: Promise<PdfJs> | null = null;

/**
 * Carrega o pdf.js por uma tag <script type="module"> (/pdfjs/loader.mjs, criado no postinstall).
 * Sem eval nem new Function: funciona com a política de segurança do site (script-src 'self').
 */
function loadPdfJs(): Promise<PdfJs> {
  if (!loading) {
    loading = new Promise<PdfJs>((resolve, reject) => {
      const w = window as unknown as { __monecontPdfJs?: PdfJs };
      if (w.__monecontPdfJs) return resolve(w.__monecontPdfJs);
      const done = () => (w.__monecontPdfJs ? resolve(w.__monecontPdfJs) : reject(new Error('pdf.js não carregou')));
      window.addEventListener('monecont-pdfjs', done, { once: true });
      const tag = document.createElement('script');
      tag.type = 'module';
      tag.src = '/pdfjs/loader.mjs';
      tag.onerror = () => reject(new Error('pdf.js não carregou'));
      document.head.appendChild(tag);
    }).then((lib) => {
      lib.GlobalWorkerOptions.workerSrc = '/pdfjs/pdf.worker.min.mjs';
      return lib;
    });
    loading.catch(() => {
      loading = null;
    });
  }
  return loading;
}

/** Junta os pedaços de texto em linhas visuais (mesma altura na página), da esquerda para a direita. */
function toLines(items: TextItem[]): string[] {
  const rows: { y: number; parts: { x: number; end: number; str: string }[] }[] = [];
  for (const it of items) {
    if (!it.str || !it.str.trim()) continue;
    const x = it.transform[4];
    const y = it.transform[5];
    let row = rows.find((r) => Math.abs(r.y - y) <= 2.5);
    if (!row) {
      row = { y, parts: [] };
      rows.push(row);
    }
    row.parts.push({ x, end: x + it.width, str: it.str });
  }
  rows.sort((a, b) => b.y - a.y);
  return rows.map((r) => {
    r.parts.sort((a, b) => a.x - b.x);
    let line = '';
    let lastEnd = -Infinity;
    for (const p of r.parts) {
      // Espaço largo entre colunas vira separador visível ("   "), para não grudar descrição e valor.
      const gap = p.x - lastEnd;
      line += line ? (gap > 8 ? '   ' : gap > 1 ? ' ' : '') : '';
      line += p.str;
      lastEnd = p.end;
    }
    return line.trim();
  });
}

export async function extractPdfText(data: ArrayBuffer, password?: string): Promise<string> {
  const lib = await loadPdfJs();
  const task = lib.getDocument({ data: new Uint8Array(data), password, isEvalSupported: false });
  let doc;
  try {
    doc = await task.promise;
  } catch (e) {
    void task.destroy();
    if (e && typeof e === 'object' && (e as { name?: string }).name === 'PasswordException') {
      throw new PdfPasswordError(password ? 'errada' : 'precisa');
    }
    throw e;
  }
  try {
    const lines: string[] = [];
    for (let n = 1; n <= doc.numPages; n++) {
      const page = await doc.getPage(n);
      const content = await page.getTextContent();
      lines.push(...toLines(content.items.filter((i): i is TextItem => 'str' in i)));
    }
    return lines.join('\n');
  } finally {
    void task.destroy();
  }
}
