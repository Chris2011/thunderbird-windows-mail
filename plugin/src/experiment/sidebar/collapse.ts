/**
 * Collapsible left pane (one shared state for mail, calendar and address
 * book, each with its own hamburger button) and a hideable message list.
 */

import { HTML_NS, allTabs, isAddressBookTab, isMailTab, mainWindow } from "../core/env";
import { t } from "../core/i18n";
import { log } from "../core/log";
import { PREF, getBool, setBool } from "../core/prefs";
import { addDockStyles } from "../core/styles";
import { tagOptions } from "../core/options";
import { resetBarCache } from "../spaces/bar";
import { resetWidthSync } from "./width";

const GLYPH_HAMBURGER = ""; // Segoe Fluent Icons: GlobalNavigationButton
const GLYPH_LIST = ""; // Segoe Fluent Icons: BulletedList

const isCollapsed = (): boolean => getBool(PREF.sidebarCollapsed);
const sidebarTitle = (): string => t(isCollapsed() ? "sidebarExpand" : "sidebarCollapse");

function makeToggle(doc: Document, id: string, glyph: string, onClick: () => void): HTMLButtonElement {
  const button = doc.createElementNS(HTML_NS, "button") as HTMLButtonElement;
  button.id = id;
  button.className = "wm-pane-toggle";
  button.textContent = glyph;
  button.addEventListener("click", onClick);
  return button;
}

const ANIMATION_MS = 300;

/** Enables the width transition in a document just for one toggle (not while dragging a splitter). */
function animate(doc: Document | null | undefined): void {
  const root = doc?.documentElement;
  if (!root) return;
  root.setAttribute("wm-animating", "true");
  doc!.defaultView?.setTimeout(() => root.removeAttribute("wm-animating"), ANIMATION_MS + 50);
}

function sidebarDocuments(): Document[] {
  const docs: Document[] = [];
  const main = mainWindow();
  if (main) docs.push(main.document);
  for (const tab of allTabs()) {
    try {
      if (isMailTab(tab)) docs.push(tab.chromeBrowser?.contentDocument);
      else if (isAddressBookTab(tab)) docs.push(tab.browser?.contentDocument);
    } catch {
      // tab not ready
    }
  }
  return docs.filter(Boolean);
}

function toggleSidebar(): void {
  sidebarDocuments().forEach(animate);
  setBool(PREF.sidebarCollapsed, !isCollapsed());
  resetWidthSync(); // restore the shared width after expanding
  applyAllSidebars();
}

/** Mail tab: attributes on about:3pane's body. */
export function applyMailState(about3: ChromeWindow): void {
  try {
    const doc = about3.document;
    if (!doc.body) return; // still loading
    const threads = getBool(PREF.threadsCollapsed);
    doc.body.toggleAttribute("wm-sidebar-collapsed", isCollapsed());
    doc.body.toggleAttribute("wm-threads-collapsed", threads);
    const folders = doc.getElementById("wmToggleFolders");
    const list = doc.getElementById("wmToggleThreads");
    if (folders) folders.title = sidebarTitle();
    if (list) list.title = t(threads ? "listShow" : "listHide");
  } catch (e) {
    log("applyMailState", e);
  }
}

export function addMailToggles(about3: ChromeWindow): void {
  const doc = about3.document;
  const header = doc.getElementById("folderPaneHeaderBar");
  if (!header || doc.getElementById("wmToggleFolders")) return;
  const list = makeToggle(doc, "wmToggleThreads", GLYPH_LIST, () => {
    animate(doc);
    setBool(PREF.threadsCollapsed, !getBool(PREF.threadsCollapsed));
    applyMailState(about3);
  });
  const folders = makeToggle(doc, "wmToggleFolders", GLYPH_HAMBURGER, toggleSidebar);
  list.style.order = "10"; // the header is "row-reverse": highest order = leftmost
  folders.style.order = "11";
  header.append(list, folders);
  applyMailState(about3);
}

/** Calendar: lives in the main window. */
function applyCalendarState(main: ChromeWindow): void {
  try {
    const doc = main.document;
    const side = doc.getElementById("calSidebar");
    if (!side) return;
    addDockStyles(main);
    tagOptions(doc);
    let button = doc.getElementById("wmToggleCalSidebar");
    if (!button) {
      button = makeToggle(doc, "wmToggleCalSidebar", GLYPH_HAMBURGER, toggleSidebar);
      side.prepend(button);
    }
    button.title = sidebarTitle();
    doc.documentElement.toggleAttribute("wm-sidebar-collapsed", isCollapsed());
  } catch (e) {
    log("applyCalendarState", e);
  }
}

/** Address book tab(s). */
function applyAddressBookState(abWin: ChromeWindow): void {
  try {
    const doc = abWin.document;
    const header = doc.getElementById("booksPaneHeaderBar");
    if (!header || doc.readyState != "complete") return;
    addDockStyles(abWin);
    tagOptions(doc);
    let button = doc.getElementById("wmToggleBooks");
    if (!button) {
      button = makeToggle(doc, "wmToggleBooks", GLYPH_HAMBURGER, toggleSidebar);
      header.prepend(button);
    }
    button.title = sidebarTitle();
    doc.body.toggleAttribute("wm-sidebar-collapsed", isCollapsed());
  } catch (e) {
    log("applyAddressBookState", e);
  }
}

export function applyAllSidebars(): void {
  const main = mainWindow();
  if (!main) return;
  applyCalendarState(main);
  for (const tab of allTabs()) {
    try {
      if (isMailTab(tab) && tab.chromeBrowser?.contentWindow) applyMailState(tab.chromeBrowser.contentWindow);
      else if (isAddressBookTab(tab) && tab.browser?.contentWindow) applyAddressBookState(tab.browser.contentWindow);
    } catch {
      // tab not ready
    }
  }
  resetBarCache();
}
