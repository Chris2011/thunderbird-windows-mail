/**
 * One shared width for the left pane in mail, calendar and address book.
 * Only the active tab is measured (that is where the user drags); all other
 * tabs get the stored width. After switching tabs the stored width is
 * applied first, because Thunderbird restores its own width on load.
 */

import { isAddressBookTab, isCalendarTab, isMailTab, mainWindow, tabmail } from "../core/env";
import { log } from "../core/log";
import { PREF, getBool, getInt, setInt } from "../core/prefs";
import { activeLeftPaneWidth } from "./geometry";

const MIN_WIDTH = 180;
let lastTab: TabInfo = null;
let synced = false;

/** Forces the stored width to be re-applied (e.g. after expanding the pane). */
export function resetWidthSync(): void {
  synced = false;
}

function setPaneWidth(tab: TabInfo, main: ChromeWindow, width: number): void {
  try {
    if (isMailTab(tab)) {
      // Set through Thunderbird's splitter, otherwise it resets the width
      const splitter = tab.chromeBrowser?.contentDocument?.getElementById("folderPaneSplitter");
      if (splitter && Math.round(splitter.width || 0) != width) splitter.width = width;
    } else if (isCalendarTab(tab)) {
      const side = main.document.getElementById("calSidebar");
      if (side && side.style.width != width + "px") {
        side.style.width = width + "px";
        side.setAttribute("width", width);
      }
    } else if (isAddressBookTab(tab)) {
      const splitter = tab.browser?.contentDocument?.getElementById("booksSplitter");
      if (splitter && Math.round(splitter.width || 0) != width) splitter.width = width;
    }
  } catch (e) {
    log("setPaneWidth", e);
  }
}

export function syncSidebarWidth(): void {
  try {
    if (getBool(PREF.sidebarCollapsed)) return;
    const main = mainWindow();
    const tm = tabmail();
    const current = tm?.currentTabInfo;
    if (!main || !current) return;
    let stored = getInt(PREF.sidebarWidth);
    const measured = activeLeftPaneWidth(main);
    if (current != lastTab) {
      lastTab = current;
      synced = false;
    }
    if (!stored && measured && measured >= 100) {
      stored = Math.max(MIN_WIDTH, Math.round(measured));
      setInt(PREF.sidebarWidth, stored);
    }
    if (!stored) return;
    if (!synced) {
      // Establish the shared width first; differences before that are not user changes
      if (measured && Math.abs(measured - stored) <= 1) synced = true;
      else setPaneWidth(current, main, stored);
    } else if (measured && measured >= 100 && Math.abs(measured - stored) > 1) {
      // The user dragged -> new shared width
      stored = Math.max(MIN_WIDTH, Math.round(measured));
      setInt(PREF.sidebarWidth, stored);
    }
    for (const tab of tm.tabInfo) {
      if (tab != current) setPaneWidth(tab, main, stored);
    }
    // The calendar sidebar exists even without an open calendar tab
    if (!isCalendarTab(current)) setPaneWidth({ mode: { name: "calendar" } }, main, stored);
  } catch (e) {
    log("syncSidebarWidth", e);
  }
}
