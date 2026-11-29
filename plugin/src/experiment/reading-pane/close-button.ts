/**
 * "Close" button in the header of an opened message: clears the selection,
 * so the reading pane falls back to the start page.
 */

import { t } from "../core/i18n";
import { log } from "../core/log";
import { addDockStyles } from "../core/styles";

function closeMessage(about3: ChromeWindow): void {
  try {
    about3.threadTree.selectedIndices = [];
  } catch (e) {
    log("closeMessage", e);
  }
}

export function ensureMessageCloseButton(about3: ChromeWindow, pane: any): void {
  try {
    const doc = pane.messageBrowser?.contentDocument;
    if (!doc || doc.readyState != "complete" || doc.getElementById("wmCloseMessage")) return;
    const bar = doc.getElementById("header-view-toolbar");
    if (!bar) return;
    addDockStyles(doc.defaultView);
    const button = doc.createXULElement("toolbarbutton");
    button.id = "wmCloseMessage";
    button.className = "toolbarbutton-1 message-header-view-button";
    button.setAttribute("label", t("close"));
    button.setAttribute("tooltiptext", t("closeMessageTooltip"));
    button.addEventListener("command", () => closeMessage(about3));
    bar.appendChild(button);
  } catch (e) {
    log("ensureMessageCloseButton", e);
  }
}
