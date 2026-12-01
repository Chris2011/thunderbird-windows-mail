/**
 * Windows Calendar opens in the month view; Thunderbird defaults to the week.
 * Only applies while the user has not picked a view yet (Thunderbird
 * remembers the chosen view in xulstore).
 */

import { mainWindow } from "../core/env";

let done = false;

export function preferMonthView(): void {
  const main = mainWindow();
  if (done || typeof main?.switchCalendarView != "function") return;
  if (!Services.xulStore.hasValue(main.document.location.href, "view-box", "selectedIndex")) {
    try {
      main.switchCalendarView("month");
    } catch {
      return; // calendar views not set up yet: try again on the next tick
    }
  }
  done = true;
}
