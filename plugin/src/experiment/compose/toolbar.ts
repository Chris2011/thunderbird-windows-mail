/**
 * Compose toolbar: never wraps; buttons that do not fit move into a kebab
 * menu at the end of the toolbar.
 */

import { t } from "../core/i18n";
import { log } from "../core/log";
import { fillOverflowItems, overflowToolbar } from "../ui/overflow";

/** Order in which buttons move into the menu. */
const COMPOSE_OVERFLOW = [
  "button-contacts", "button-encryption-options", "button-encryption", "spellingButton", "button-save", "button-attach",
] as const;

export function updateComposeOverflow(win: ChromeWindow): void {
  try {
    const doc = win.document;
    const bar = doc.getElementById("composeToolbar2");
    if (!bar || bar.clientWidth < 100) return;
    if (!doc.getElementById("wmComposeMore")) {
      const more = doc.createXULElement("toolbarbutton");
      more.id = "wmComposeMore";
      more.className = "toolbarbutton-1";
      more.setAttribute("type", "menu");
      more.setAttribute("tooltiptext", t("more"));
      const popup = doc.createXULElement("menupopup");
      popup.addEventListener("popupshowing", (e: Event) => {
        if (e.target == popup) fillOverflowItems(doc, popup, bar);
      });
      more.append(popup);
      bar.append(more);
    }
    overflowToolbar(win, bar, bar.clientWidth - 24, COMPOSE_OVERFLOW, 40);
  } catch (e) {
    log("updateComposeOverflow", e);
  }
}
