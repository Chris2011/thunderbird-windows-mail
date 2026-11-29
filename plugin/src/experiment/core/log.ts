/**
 * Minimal file logger for troubleshooting: appends to <profile>/wm-dock.log.
 */

export function log(...args: unknown[]): void {
  try {
    const text = args
      .map(a => (a instanceof Error || (a as any)?.stack ? `${a}\n${(a as any).stack}` : String(a)))
      .join(" ");
    const line = `${new Date().toISOString()} ${text}\n`;
    const file = Services.dirsvc.get("ProfD", Ci.nsIFile);
    file.append("wm-dock.log");
    const out = Cc["@mozilla.org/network/file-output-stream;1"].createInstance(Ci.nsIFileOutputStream);
    out.init(file, 0x02 | 0x08 | 0x10, 0o644, 0); // WRONLY | CREATE | APPEND
    const conv = Cc["@mozilla.org/intl/converter-output-stream;1"].createInstance(Ci.nsIConverterOutputStream);
    conv.init(out, "UTF-8");
    conv.writeString(line);
    conv.close();
  } catch (e) {
    console.error("wm-dock log", e);
  }
}

/** Runs fn and logs (instead of throwing) any error. */
export function guarded<T>(label: string, fn: () => T): T | undefined {
  try {
    return fn();
  } catch (e) {
    log(label, e);
    return undefined;
  }
}
