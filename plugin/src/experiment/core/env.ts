/**
 * Shared constants and helpers to reach Thunderbird's windows and tabs.
 */

export const HTML_NS = "http://www.w3.org/1999/xhtml";
export const COMPOSE_URL = "chrome://messenger/content/messengercompose/messengercompose.xhtml";

export function mainWindow(): ChromeWindow | null {
  return Services.wm.getMostRecentWindow("mail:3pane");
}

export function tabmail(): any {
  const main = mainWindow();
  return main ? main.document.getElementById("tabmail") : null;
}

/** about:3pane window of the active mail tab, or null. */
export function currentAbout3(): ChromeWindow | null {
  return tabmail()?.currentAbout3Pane || null;
}

/** All open tabs of the main window. */
export function allTabs(): TabInfo[] {
  return tabmail()?.tabInfo || [];
}

export function isMailTab(tab: TabInfo): boolean {
  return tab?.mode?.name == "mail3PaneTab";
}

export function isAddressBookTab(tab: TabInfo): boolean {
  return tab?.mode?.name == "addressBookTab";
}

export function isCalendarTab(tab: TabInfo): boolean {
  return ["calendar", "tasks"].includes(tab?.mode?.name);
}

export function createTimer(callback: () => void, ms: number): any {
  const timer = Cc["@mozilla.org/timer;1"].createInstance(Ci.nsITimer);
  timer.initWithCallback({ notify: callback }, ms, Ci.nsITimer.TYPE_REPEATING_SLACK);
  return timer;
}
