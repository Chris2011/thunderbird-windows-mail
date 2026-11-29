/**
 * Bottom bar (Mail, Address Book, Calendar, Tasks, ...) when the Windows
 * Mail theme puts it horizontally below the left pane: its width follows
 * the left pane of the active tab; buttons that do not fit and Settings
 * live in a kebab menu.
 */

import { HTML_NS, mainWindow } from "../core/env";
import { t } from "../core/i18n";
import { log } from "../core/log";
import { addDockStyles } from "../core/styles";
import { activeLeftPaneWidth } from "../sidebar/geometry";

/** Order in which buttons move into the kebab menu. */
const OVERFLOW_ORDER = ["chatButton", "tasksButton", "addressBookButton", "calendarButton", "mailButton"];
const MIN_BAR = 56;
const PADDING = 16;
const KEBAB = 40;

let lastKey = "";
const buttonWidths = new Map<string, number>();

export function resetBarCache(): void {
  lastKey = "";
}

function ensureMoreButton(main: ChromeWindow, bar: Element): void {
  const doc = main.document;
  if (doc.getElementById("wmSpacesMore")) return;
  const top = bar.querySelector(".spaces-toolbar-top-container");
  if (!top) return;
  const more = doc.createElementNS(HTML_NS, "button");
  more.id = "wmSpacesMore";
  more.className = "spaces-toolbar-button";
  more.title = t("more");
  more.append(doc.createElementNS(HTML_NS, "img"));
  const popup = doc.createXULElement("menupopup");
  popup.id = "wmSpacesMorePopup";
  (doc.getElementById("mainPopupSet") || doc.documentElement).append(popup);
  more.addEventListener("click", () => {
    popup.replaceChildren();
    const addItem = (button: any) => {
      const item = doc.createXULElement("menuitem");
      item.setAttribute("label", button.title || button.getAttribute("aria-label") || button.id);
      item.addEventListener("command", () => button.click());
      popup.append(item);
    };
    // First what no longer fits into the bar, then Settings
    const hidden = [...bar.querySelectorAll(".spaces-toolbar-button[wm-overflow]")];
    hidden.forEach(addItem);
    const settings = doc.getElementById("settingsButton");
    if (settings) {
      if (hidden.length) popup.append(doc.createXULElement("menuseparator"));
      addItem(settings);
    }
    popup.openPopup(more, "before_start");
  });
  top.append(more);
}

export function updateSpacesBar(): void {
  try {
    const main = mainWindow();
    if (!main) return;
    const doc = main.document;
    const bar = doc.getElementById("spacesToolbar");
    if (!bar || bar.hidden) return;
    addDockStyles(main);
    const root = doc.documentElement;
    // Only when the theme shows the bar horizontally at the bottom
    if (main.getComputedStyle(bar).flexDirection != "row") {
      if (root.style.getPropertyValue("--wm-pane-width")) root.style.removeProperty("--wm-pane-width");
      for (const b of bar.querySelectorAll("[wm-overflow]")) b.removeAttribute("wm-overflow");
      bar.removeAttribute("wm-has-overflow");
      bar.removeAttribute("wm-dynamic");
      return;
    }
    const pane = activeLeftPaneWidth(main);
    if (pane === null) return; // tab without a left pane: keep the last width
    const width = Math.max(MIN_BAR, Math.round(pane));
    bar.setAttribute("wm-dynamic", "true");
    ensureMoreButton(main, bar);
    const buttons: any[] = [...bar.querySelectorAll(".spaces-toolbar-button")].filter(
      (b: any) =>
        !["wmSpacesMore", "collapseButton", "settingsButton"].includes(b.id) &&
        !b.hidden &&
        // buttons hidden by CSS (e.g. chat in the theme) do not count
        (b.hasAttribute("wm-overflow") || main.getComputedStyle(b).display != "none")
    );
    for (const b of buttons) {
      if (!b.hasAttribute("wm-overflow") && b.offsetWidth) buttonWidths.set(b.id, b.offsetWidth + 2);
    }
    const key = width + ":" + buttons.length;
    if (key == lastKey) return;
    lastKey = key;
    root.style.setProperty("--wm-pane-width", width + "px");
    const need = (b: any) => buttonWidths.get(b.id) || 40;
    let total = PADDING + KEBAB + buttons.reduce((sum, b) => sum + need(b), 0);
    const hide = new Set<any>();
    for (const id of OVERFLOW_ORDER) {
      if (total <= width) break;
      const b = buttons.find(x => x.id == id);
      if (b) {
        hide.add(b);
        total -= need(b);
      }
    }
    for (const b of buttons) b.toggleAttribute("wm-overflow", hide.has(b));
    bar.toggleAttribute("wm-has-overflow", hide.size > 0);
  } catch (e) {
    log("updateSpacesBar", e);
  }
}

export function cleanupSpacesBar(): void {
  try {
    const doc = mainWindow()?.document;
    if (!doc) return;
    doc.documentElement.style.removeProperty("--wm-pane-width");
    for (const b of doc.querySelectorAll("[wm-overflow]")) b.removeAttribute("wm-overflow");
    const bar = doc.getElementById("spacesToolbar");
    bar?.removeAttribute("wm-has-overflow");
    bar?.removeAttribute("wm-dynamic");
    doc.getElementById("wmSpacesMore")?.remove();
    doc.getElementById("wmSpacesMorePopup")?.remove();
  } catch {
    // window gone
  }
}
