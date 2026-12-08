/**
 * "All | Unread" tabs above the message list, in the place of Windows Mail's
 * "Focused | Other" (Thunderbird has no focused inbox). They switch
 * Thunderbird's own "unread only" view. Only shown by the theme.
 */

import { mainWindow } from "../core/env";
import { t } from "../core/i18n";
import { getBool, PREF, setBool } from "../core/prefs";

function update(about3: ChromeWindow, bar: Element): void {
  const unread = !!about3.gViewWrapper?.showUnreadOnly;
  for (const button of bar.querySelectorAll("button")) {
    button.setAttribute("aria-selected", String((button.dataset.unread == "true") == unread));
  }
}

export function ensureListTabs(about3: ChromeWindow): void {
  const doc = about3.document;
  const header = doc.getElementById("threadPaneHeaderBar");
  if (!header) return;
  let bar = doc.getElementById("wmListTabs");
  if (!bar) {
    bar = doc.createElement("div");
    bar.id = "wmListTabs";
    bar.setAttribute("role", "tablist");
    for (const [unread, key] of [[false, "tabAll"], [true, "tabUnread"]] as const) {
      const button = doc.createElement("button");
      button.setAttribute("role", "tab");
      button.dataset.unread = String(unread);
      button.textContent = t(key);
      button.addEventListener("click", () => {
        if (about3.gViewWrapper) about3.gViewWrapper.showUnreadOnly = unread;
        update(about3, bar!);
      });
      bar.append(button);
    }
    header.after(bar);
  }
  update(about3, bar);
}

/**
 * Windows Mail has Sync next to the filter above the message list. Move
 * Thunderbird's own Get Messages button there, so it stays visible with the
 * side pane collapsed; its click and context menu come along with it.
 */
export function moveGetMessages(about3: ChromeWindow): void {
  const doc = about3.document;
  const button = doc.getElementById("folderPaneGetMessages");
  const end = doc.querySelector("#threadPaneHeaderBar .list-header-bar-container-end");
  if (button && end && button.parentNode != end) end.prepend(button);
}

/**
 * The quick filter's result count ("3 messages") squeezes the filter field.
 * Show it in the header instead, in place of the folder count while filtering.
 */
export function moveFilterCount(about3: ChromeWindow): void {
  const doc = about3.document;
  const label = doc.getElementById("qfb-results-label");
  const counts = doc.getElementById("threadPaneFolderCountContainer");
  if (!label || !counts || label.parentNode == counts) return;
  label.classList.add("thread-pane-count-info"); // same look as the folder count
  counts.append(label);
}

const TEXT_FILTERS = ["qfb-qs-sender", "qfb-qs-recipients", "qfb-qs-subject", "qfb-qs-body"];

/**
 * "Filter messages by" (sender, recipients, subject, body) as check items in
 * the quick filter menu instead of a row below the field, so it is always
 * reachable. The items switch Thunderbird's own (hidden) buttons. Searching
 * the message body is on until the user changes the choice once.
 */
export function ensureFilterMenu(about3: ChromeWindow): void {
  const doc = about3.document;
  // once: search the message body too (Thunderbird's default leaves it out); later choices stay
  const qfb = about3.quickFilterBar;
  if (qfb && !getBool(PREF.bodySearchOn)) {
    const { XULStoreUtils } = ChromeUtils.importESModule("resource:///modules/XULStoreUtils.sys.mjs");
    const stored = JSON.parse(XULStoreUtils.getValue("messenger", "quickFilter", "textFilters") || "{}");
    const states = { sender: true, recipients: true, subject: true, ...stored, body: true };
    XULStoreUtils.setValue("messenger", "quickFilter", "textFilters", JSON.stringify(states));
    Object.assign(qfb.getFilterValueForMutation("text").states, states);
    qfb.reflectFiltererState("text");
    setBool(PREF.bodySearchOn, true);
  }

  const popup = doc.getElementById("quickFilterButtonsContext");
  if (!popup || popup.querySelector(".wm-text-filter")) return;
  const buttons = TEXT_FILTERS.map(id => doc.getElementById(id) as any);
  if (buttons.some(button => !button)) return;

  const separator = doc.createXULElement("menuseparator");
  const caption = doc.createXULElement("menuitem");
  caption.setAttribute("disabled", "true");
  const items = buttons.map(button => {
    const item = doc.createXULElement("menuitem");
    item.setAttribute("type", "checkbox");
    item.setAttribute("closemenu", "none");
    item.addEventListener("command", () => button.click());
    return item;
  });
  for (const node of [separator, caption, ...items]) node.classList.add("wm-text-filter");
  popup.append(separator, caption, ...items);
  popup.addEventListener("popupshowing", () => {
    // labels from Thunderbird's own buttons, so they follow its language
    caption.setAttribute("label", (doc.getElementById("qfb-qs-label")?.textContent ?? "").replace(/:\s*$/, ""));
    items.forEach((item, i) => {
      item.setAttribute("label", buttons[i].textContent.trim());
      item.toggleAttribute("checked", !!buttons[i].pressed);
    });
  });
}

/**
 * Spinner on Get Messages while Thunderbird works: follows the main window's
 * status feedback (the activity shown in the status bar), so it runs as long as that.
 */
export function updateSyncState(about3: ChromeWindow | null | undefined): void {
  const button = about3?.document.getElementById("folderPaneGetMessages");
  if (!button) return;
  const busy = !!mainWindow()?.MsgStatusFeedback?._meteorsSpinning;
  if (button.hasAttribute("wm-busy") != busy) button.toggleAttribute("wm-busy", busy);
}
