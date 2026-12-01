// Copia o leitor de PDF (pdf.js) para public/pdfjs, de onde o site o carrega só quando alguém importa um PDF.
// Roda sozinho depois do `npm install` (postinstall), inclusive na Vercel.
import { copyFileSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const from = join(root, 'node_modules', 'pdfjs-dist', 'build');
const to = join(root, 'public', 'pdfjs');

if (!existsSync(from)) {
  console.warn('[copy-pdfjs] pdfjs-dist não encontrado; pulando.');
  process.exit(0);
}
mkdirSync(to, { recursive: true });
for (const f of ['pdf.min.mjs', 'pdf.worker.min.mjs']) copyFileSync(join(from, f), join(to, f));
// Carregador sem eval: o site importa o pdf.js por <script type="module"> e recebe o aviso.
writeFileSync(
  join(to, 'loader.mjs'),
  [
    "import * as lib from './pdf.min.mjs';",
    'window.__monecontPdfJs = lib;',
    "window.dispatchEvent(new Event('monecont-pdfjs'));",
    '',
  ].join('\n'),
);
console.log('[copy-pdfjs] pdf.js copiado para public/pdfjs');
