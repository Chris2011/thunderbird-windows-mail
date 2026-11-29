/**
 * UI strings from _locales/<lang>/messages.json (English is the default).
 */

let extension: any = null;

export function initI18n(ext: any): void {
  extension = ext;
}

export function t(key: string): string {
  try {
    const text = extension?.localizeMessage(key);
    if (text) return text;
  } catch {
    // fall through
  }
  return key;
}
