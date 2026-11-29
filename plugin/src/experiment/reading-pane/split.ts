/**
 * Split view: selecting a message while a draft is embedded shows the
 * message next to the draft, with a drag handle to change the ratio.
 */

import { HTML_NS } from "../core/env";
import { t } from "../core/i18n";
import { PREF, getString, setString } from "../core/prefs";

const MIN_RATIO = 0.2;
const MAX_RATIO = 0.8;

export function addSplitHandle(about3: ChromeWindow, pane: any): void {
  const doc = about3.document;
  doc.getElementById("wmSplitHandle")?.remove();
  const handle = doc.createElementNS(HTML_NS, "div");
  handle.id = "wmSplitHandle";
  handle.title = t("dragToResize");
  pane.style.setProperty("--wm-split-ratio", getString(PREF.splitRatio, "50%"));
  handle.addEventListener("pointerdown", (e: PointerEvent) => {
    e.preventDefault();
    handle.setPointerCapture(e.pointerId);
    const move = (ev: PointerEvent) => {
      const rect = pane.getBoundingClientRect();
      const ratio = Math.min(MAX_RATIO, Math.max(MIN_RATIO, (ev.clientX - rect.left) / rect.width));
      pane.style.setProperty("--wm-split-ratio", (ratio * 100).toFixed(1) + "%");
    };
    const up = (ev: PointerEvent) => {
      handle.releasePointerCapture(ev.pointerId);
      handle.removeEventListener("pointermove", move);
      handle.removeEventListener("pointerup", up);
      setString(PREF.splitRatio, pane.style.getPropertyValue("--wm-split-ratio"));
    };
    handle.addEventListener("pointermove", move);
    handle.addEventListener("pointerup", up);
  });
  pane.append(handle);
}

export function removeSplitHandle(about3: ChromeWindow): void {
  about3.document.getElementById("wmSplitHandle")?.remove();
}

/**
 * Called after the reading pane changed what it shows. While composing,
 * a displayed message switches the split view on, clearing switches it off.
 */
export function updateSplitState(pane: any, method: string): void {
  if (!["displayMessage", "displayMessages", "clearAll"].includes(method)) return;
  const shown = !pane.messageBrowser.hidden || !pane.multiMessageBrowser.hidden;
  pane.toggleAttribute("wm-split", method != "clearAll" && shown);
}
