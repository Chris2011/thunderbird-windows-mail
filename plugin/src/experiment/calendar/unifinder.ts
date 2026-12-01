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
  // The unifinder view exists only once the calendar is set up
  if (!box || typeof win.toggleUnifinder != "function" || !win.getUnifinderView?.()) return;
  if (!box.hidden) win.toggleUnifinder();
  setBool(PREF.unifinderHidden, true);
}
