/**
 * Texto de um PDF (extrato ou fatura). No celular ainda não: chega com o servidor da Conta Monecont.
 * A versão do navegador está em pdfText.web.ts.
 */
export { PdfPasswordError } from './pdfPassword';

export const PDF_SUPPORTED = false;

export async function extractPdfText(_data: ArrayBuffer, _password?: string): Promise<string> {
  throw new Error('No celular, a leitura de PDF chega em breve. Por enquanto, importe pelo site ou use OFX/CSV.');
}
