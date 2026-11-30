/**
 * UI strings from _locales/<lang>/messages.json (English is the default).
 */

let extension: any = null;

export function initI18n(ext: any): void {
  extension = ext;
}

/** URL of a file inside the add-on, e.g. the options page. */
export const extensionUrl = (path: string): string => extension?.getURL(path) ?? "";

export function t(key: string): string {
  try {
    const text = extension?.localizeMessage(key);
    if (text) return text;
  } catch {
    // fall through
  }
  return key;
}
