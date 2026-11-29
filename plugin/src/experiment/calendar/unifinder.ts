/**
 * Windows Calendar has no event search list above the views. Hide
 * Thunderbird's ("Find Events") once; the user can show it again from the
 * toolbar, and Thunderbird remembers that choice.
 */

import { mainWindow } from "../core/env";
import { PREF, getBool, setBool } from "../core/prefs";

export function hideUnifinderOnce(): void {
  if (getBool(PREF.unifinderHidden)) return;
  const win = mainWindow();
  const box = win?.document.getElementById("bottom-events-box");
  if (!box || typeof win.toggleUnifinder != "function") return;
  if (!box.hidden) win.toggleUnifinder();
  setBool(PREF.unifinderHidden, true);
}
