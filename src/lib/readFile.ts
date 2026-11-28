import type { DocumentPickerAsset } from 'expo-document-picker';
import { File } from 'expo-file-system';
import { Platform } from 'react-native';

/** Lê o arquivo escolhido como texto. Extratos de bancos brasileiros às vezes vêm em Latin-1. */
export async function readPickedFile(asset: DocumentPickerAsset): Promise<string> {
  let buffer: ArrayBuffer;
  if (Platform.OS === 'web') {
    buffer = asset.file ? await asset.file.arrayBuffer() : await (await fetch(asset.uri)).arrayBuffer();
  } else {
    buffer = await new File(asset.uri).arrayBuffer();
  }
  return decodeText(new Uint8Array(buffer));
}

/** UTF-8 quando válido; senão Latin-1 (Windows-1252 nos caracteres comuns). */
export function decodeText(bytes: Uint8Array): string {
  const utf8 = decodeUtf8(bytes);
  if (utf8 !== null) return utf8;
  let out = '';
  for (let i = 0; i < bytes.length; i++) out += String.fromCharCode(bytes[i]);
  return out;
}

function decodeUtf8(b: Uint8Array): string | null {
  let out = '';
  let i = 0;
  if (b[0] === 0xef && b[1] === 0xbb && b[2] === 0xbf) i = 3;
  const chunk: number[] = [];
  const flush = () => {
    out += String.fromCodePoint(...chunk);
    chunk.length = 0;
  };
  while (i < b.length) {
    const c = b[i];
    let cp: number;
    let extra: number;
    if (c < 0x80) {
      cp = c;
      extra = 0;
    } else if (c >= 0xc2 && c < 0xe0) {
      cp = c & 0x1f;
      extra = 1;
    } else if (c >= 0xe0 && c < 0xf0) {
      cp = c & 0x0f;
      extra = 2;
    } else if (c >= 0xf0 && c < 0xf5) {
      cp = c & 0x07;
      extra = 3;
    } else return null;
    if (i + extra >= b.length + (extra ? 0 : 1)) return null;
    for (let k = 1; k <= extra; k++) {
      const n = b[i + k];
      if (n === undefined || (n & 0xc0) !== 0x80) return null;
      cp = (cp << 6) | (n & 0x3f);
    }
    chunk.push(cp);
    if (chunk.length >= 4096) flush();
    i += extra + 1;
  }
  flush();
  return out;
}

/** Lê o arquivo escolhido como bytes (para PDF). */
export async function readPickedBytes(asset: DocumentPickerAsset): Promise<ArrayBuffer> {
  if (Platform.OS === 'web') return asset.file ? asset.file.arrayBuffer() : (await fetch(asset.uri)).arrayBuffer();
  return new File(asset.uri).arrayBuffer();
}

export function isPdfAsset(asset: Pick<DocumentPickerAsset, 'name' | 'mimeType'>): boolean {
  return asset.mimeType === 'application/pdf' || asset.name.toLowerCase().endsWith('.pdf');
}
