import { MAX_SOURCE_LENGTH } from './analyzerModel';

/*
 * Client-side checks for an uploaded source file. They only spare the user a round trip:
 * the server validates the extension and the size again.
 */

export type UploadProblem = 'wrongExtension' | 'tooLarge' | 'readFailed';

/** ".cs" and "cs" are both accepted from the API; the result always starts with a dot. */
export function normalizeExtensions(extensions: ReadonlyArray<string>): string[] {
  return extensions
    .map((extension) => extension.trim().toLowerCase())
    .filter((extension) => extension !== '')
    .map((extension) => (extension.startsWith('.') ? extension : `.${extension}`));
}

function hasAllowedExtension(fileName: string, extensions: ReadonlyArray<string>): boolean {
  const lowerName = fileName.toLowerCase();
  return normalizeExtensions(extensions).some(
    (extension) => lowerName.length > extension.length && lowerName.endsWith(extension),
  );
}

/** A UTF-8 file with more bytes than this cannot fit the character limit, so it is not even read. */
const MAX_FILE_BYTES = MAX_SOURCE_LENGTH * 4;

function readText(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('The file could not be read as text.'));
      }
    };
    reader.onerror = () => reject(reader.error ?? new Error('The file could not be read.'));
    reader.readAsText(file);
  });
}

/** Bytes that are not valid UTF-8 (for example a Windows-1254 file) are decoded to this replacement character. */
const REPLACEMENT_CHARACTER = String.fromCharCode(0xfffd);

export type UploadResult = { ok: true; text: string } | { ok: false; problem: UploadProblem };

/** Reads a source file as text (UTF-8) after checking its extension and size. Never throws. */
export async function readSourceFile(file: File, extensions: ReadonlyArray<string>): Promise<UploadResult> {
  if (!hasAllowedExtension(file.name, extensions)) {
    return { ok: false, problem: 'wrongExtension' };
  }
  if (file.size > MAX_FILE_BYTES) {
    return { ok: false, problem: 'tooLarge' };
  }
  try {
    const text = await readText(file);
    if (text.includes(REPLACEMENT_CHARACTER)) {
      // Refusing is better than silently storing and analysing damaged source.
      return { ok: false, problem: 'readFailed' };
    }
    return text.length > MAX_SOURCE_LENGTH ? { ok: false, problem: 'tooLarge' } : { ok: true, text };
  } catch {
    return { ok: false, problem: 'readFailed' };
  }
}
