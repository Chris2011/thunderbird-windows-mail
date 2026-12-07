/**
 * Option "Full Windows 10/11 Mail UI": the calendar header like Windows
 * Calendar - up/down arrows, month title, "Today" with its label and a view
 * drop-down instead of the Day/Week/... tabs. The layout itself is CSS in
 * the theme; this adds the parts CSS cannot (label text, drop-down).
 */

import { HTML_NS, mainWindow } from "../core/env";
import { t } from "../core/i18n";
import { isOn } from "../core/options";

export function ensureWindowsCalendarHeader(): void {
  const doc = mainWindow()?.document;
  const toggle = doc?.getElementById("viewToggle");
  if (!doc || !toggle) return;

  const today = doc.getElementById("todayViewButton");
  if (today && today.getAttribute("wm-label") != t("today")) today.setAttribute("wm-label", t("today"));
  // Thunderbird sizes icon-only buttons to the icon; the label needs room
  today?.classList.toggle("icon-only", !isOn("windowsUi"));

  let button = doc.getElementById("wmViewMenu");
  if (!button) {
    button = doc.createElementNS(HTML_NS, "button") as HTMLButtonElement;
    button.id = "wmViewMenu";
    button.className = "button button-flat";
    button.setAttribute("type", "button");
    const popup = doc.createXULElement("menupopup");
    popup.id = "wmViewMenuPopup";
    popup.addEventListener("popupshowing", () => {
      popup.replaceChildren(
        ...[...toggle.children].map(tab => {
          const item = doc.createXULElement("menuitem");
          item.setAttribute("type", "radio");
          item.setAttribute("label", tab.textContent ?? "");
          if (tab.getAttribute("aria-selected") == "true") item.setAttribute("checked", "true");
          item.addEventListener("command", () => (tab as HTMLElement).click());
          return item;
        }),
      );
    });
    (doc.getElementById("mainPopupSet") ?? doc.documentElement).append(popup);
    button.addEventListener("click", () => (popup as any).openPopup(button, "after_end"));
    toggle.after(button);
  }
  const label = `${toggle.querySelector('[aria-selected="true"]')?.textContent ?? ""} ▾`;
  if (button.textContent != label) button.textContent = label;
}
