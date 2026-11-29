/**
 * Message header toolbar: never wraps; buttons that do not fit move into
 * Thunderbird's own "More" menu.
 */

import { log } from "../core/log";
import { addDockStyles } from "../core/styles";
import { fillOverflowItems, overflowToolbar } from "../ui/overflow";

/** Order in which buttons move into the menu. */
const HEADER_OVERFLOW = [
  "starMessageButton", "hdrJunkButton", "hdrArchiveButton", "hdrTrashButton", "hdrForwardButton",
  "hdrFollowupButton", "hdrReplyListButton", "hdrReplyAllButton", "hdrSmartReplyButton", "hdrReplyToSenderButton",
] as const;

export function updateHeaderOverflow(about3: ChromeWindow | null): void {
  try {
    const pane = about3?.document.getElementById("messagePane");
    if (!pane?.messageBrowser || pane.messageBrowser.hidden) return;
    const doc = pane.messageBrowser.contentDocument;
    const bar = doc?.getElementById("header-view-toolbar");
    const row = doc?.getElementById("headerSenderToolbarContainer");
    if (!bar || !row || row.clientWidth < 100) return;
    const win = doc.defaultView;
    addDockStyles(win);
    const popup = doc.getElementById("otherActionsPopup");
    if (popup && !popup.__wmHooked) {
      popup.__wmHooked = true;
      popup.addEventListener("popupshowing", (e: Event) => {
        if (e.target == popup) fillOverflowItems(doc, popup, bar);
      });
    }
    overflowToolbar(win, bar, row.clientWidth - 12, HEADER_OVERFLOW, 0);
  } catch (e) {
    log("updateHeaderOverflow", e);
  }
}
