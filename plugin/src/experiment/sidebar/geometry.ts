/**
 * Width of the left pane of the active tab (folders, calendar sidebar,
 * address books).
 */

import { isAddressBookTab, isCalendarTab, isMailTab } from "../core/env";

export function leftPaneElement(main: ChromeWindow, tab: TabInfo): Element | null {
  try {
    if (isMailTab(tab)) return tab.chromeBrowser?.contentDocument?.getElementById("folderPane") ?? null;
    if (isCalendarTab(tab)) return main.document.getElementById("calSidebar");
    if (isAddressBookTab(tab)) return tab.browser?.contentDocument?.getElementById("booksPane") ?? null;
    if (tab?.mode?.name == "chat") return main.document.getElementById("listPaneBox");
  } catch {
    // tab not ready
  }
  return null;
}

/** Width in px of the active tab's left pane; null for tabs without one. */
export function activeLeftPaneWidth(main: ChromeWindow): number | null {
  const tab = main.document.getElementById("tabmail")?.currentTabInfo;
  const el = leftPaneElement(main, tab);
  if (!el) return null;
  const width = el.getBoundingClientRect().width;
  return width > 0 ? width : 0;
}
