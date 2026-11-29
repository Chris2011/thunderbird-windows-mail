/* Windows Mail Dock
 * 1. Neue Mail / Antworten / Weiterleiten öffnet Thunderbirds echtes
 *    Verfassen-Fenster nicht als eigenes Fenster, sondern eingebettet im
 *    Lesebereich des Hauptfensters.
 * 2. Steht im Lesebereich nichts (keine Mail gewählt), wird die Startseite
 *    angezeigt (mailnews.start_page.url, hier: heise).
 * Fallback: Geht etwas nicht (anderer Tab offen, schon ein Entwurf im
 * Lesebereich), öffnet Thunderbird ganz normal ein Fenster. */
"use strict";

var { ExtensionCommon } = ChromeUtils.importESModule("resource://gre/modules/ExtensionCommon.sys.mjs");
var { MailServices } = ChromeUtils.importESModule("resource:///modules/MailServices.sys.mjs");
const COMPOSE_URL = "chrome://messenger/content/messengercompose/messengercompose.xhtml";
const HTML_NS = "http://www.w3.org/1999/xhtml";

let started = false;
let paneTimer = null;
let embed = null; // { about3, frame, args, win }
const patchedPanes = new WeakSet();

// ---------- Protokoll (Fehlersuche): <Profil>\wm-dock.log ----------
function log(...args) {
  try {
    const line = `${new Date().toISOString()} ${args.map(a => (a && a.stack ? `${a}\n${a.stack}` : String(a))).join(" ")}\n`;
    const file = Services.dirsvc.get("ProfD", Ci.nsIFile);
    file.append("wm-dock.log");
    const os = Cc["@mozilla.org/network/file-output-stream;1"].createInstance(Ci.nsIFileOutputStream);
    os.init(file, 0x02 | 0x08 | 0x10, 0o644, 0); // WRONLY | CREATE | APPEND
    const conv = Cc["@mozilla.org/intl/converter-output-stream;1"].createInstance(Ci.nsIConverterOutputStream);
    conv.init(os, "UTF-8");
    conv.writeString(line);
    conv.close();
  } catch (e) {
    console.error("wm-dock log", e);
  }
}
log("Skript geladen");

// ---------- Eigenes Styling (funktioniert ohne das Theme) ----------
// Nutzt die Farben des Windows-Mail-Themes (--wm-*), falls vorhanden,
// sonst Thunderbirds eigene Farben.
const DOCK_CSS = `
#messagePane[wm-composing] > :not(#wmComposeFrame, #messageBrowser, #multiMessageBrowser, #wmSplitHandle) { display: none !important; }
#messagePane[wm-composing]:not([wm-split]) > :is(#messageBrowser, #multiMessageBrowser) { display: none !important; }
#messagePane[wm-composing][wm-split] { flex-direction: row !important; }
#messagePane[wm-composing][wm-split] > #wmComposeFrame { order: 1; flex: 0 0 var(--wm-split-ratio, 50%); min-width: 0; width: auto; }
#messagePane[wm-composing][wm-split] > :is(#messageBrowser, #multiMessageBrowser):not([hidden]) {
  order: 3; flex: 1 1 0; min-width: 0; height: auto;
  border-inline-start: 1px solid var(--wm-border, var(--splitter-color));
}
#wmComposeFrame { flex: 1 1 auto; width: 100%; height: 100%; border: none; }
#wmSiteBar {
  display: flex; gap: 4px; padding: 8px 16px 0; flex: 0 0 auto;
  background-color: var(--wm-bg, var(--layout-background-1));
  border-bottom: 1px solid var(--wm-border, var(--splitter-color));
}
#wmSiteBar[hidden] { display: none; }
#wmSiteBar .wm-site {
  appearance: none; background: transparent; border: none;
  border-bottom: 2px solid transparent; border-radius: 0; margin: 0;
  padding: 6px 12px 8px; font: inherit; cursor: pointer;
  color: var(--wm-text-2, var(--layout-color-2));
}
#wmSiteBar .wm-site:hover {
  color: var(--wm-text, var(--layout-color-1));
  background-color: var(--wm-bg-2, var(--layout-background-2));
}
#wmSiteBar .wm-site.active {
  color: var(--wm-accent-text, var(--selected-item-color));
  border-bottom-color: currentColor; font-weight: 600;
}
#wmCloseMessage { list-style-image: var(--icon-close); }
/* Knöpfe zum Ein-/Ausklappen (Ordnerleiste, Mail-Liste) */
.wm-pane-toggle {
  appearance: none; background: transparent; border: none; border-radius: 4px; margin: 0 2px;
  min-width: 36px; height: 32px; padding: 0; cursor: pointer; color: inherit;
  font: 16px "Segoe Fluent Icons", "Segoe MDL2 Assets", sans-serif;
}
.wm-pane-toggle:hover { background-color: rgba(127, 127, 127, 0.2); }
/* Ordnerleiste eingeklappt: schmale Leiste nur mit Symbolen */
body[wm-sidebar-collapsed] { --folderPaneSplitter-width: 56px !important; }
body[wm-sidebar-collapsed] #folderPane { min-inline-size: 56px !important; }
body[wm-sidebar-collapsed] #folderPaneSplitter { display: none !important; }
body[wm-sidebar-collapsed] #folderPaneHeaderBar { flex-direction: column !important; align-items: center !important; padding-inline: 0 !important; }
body[wm-sidebar-collapsed] #folderPaneHeaderBar > :not(.wm-pane-toggle, #folderPaneWriteMessage) { display: none !important; }
body[wm-sidebar-collapsed] #wmToggleFolders { order: -2 !important; }
body[wm-sidebar-collapsed] #wmToggleThreads { order: -1 !important; }
body[wm-sidebar-collapsed] #folderPaneWriteMessage { font-size: 0 !important; min-width: 36px !important; padding-inline: 10px !important; }
body[wm-sidebar-collapsed] #folderTree :is(.name, .unread-count, .total-count, .folder-size, .twisty, .mode-container) { display: none !important; }
body[wm-sidebar-collapsed] #folderTree li > .container { justify-content: center !important; padding-inline: 0 !important; margin-inline: 0 !important; }
body[wm-sidebar-collapsed] #folderTree .icon { margin-inline: 0 !important; }
body[wm-sidebar-collapsed] #folderTree ul { --depth: 0 !important; --indent: 0px !important; }
/* Gleiche Mindestbreite der linken Leiste in allen Bereichen */
body:not([wm-sidebar-collapsed]) #folderPane { min-inline-size: 180px !important; }
:root:not([wm-sidebar-collapsed]) #calSidebar { min-inline-size: 180px !important; }
body:not([wm-sidebar-collapsed]) { --ab-pane-min-width: 180px !important; }
/* Kalender: Leiste eingeklappt (gleicher Zustand wie die Ordnerleiste) */
:root[wm-sidebar-collapsed] #calSidebar { width: 56px !important; min-width: 56px !important; max-width: 56px !important; }
:root[wm-sidebar-collapsed] #calsidebar_splitter { display: none !important; }
:root[wm-sidebar-collapsed] #calSidebar > :not(#wmToggleCalSidebar, #primaryButtonSidePanel) { display: none !important; }
:root[wm-sidebar-collapsed] #primaryButtonSidePanel { flex-direction: column !important; align-items: center !important; padding-inline: 0 !important; }
:root[wm-sidebar-collapsed] #primaryButtonSidePanel button { font-size: 0 !important; min-width: 36px !important; padding-inline: 10px !important; margin-inline: 0 !important; }
#wmToggleCalSidebar { align-self: flex-start; margin: 6px 10px 0; }
:root[wm-sidebar-collapsed] #wmToggleCalSidebar { align-self: center; margin-inline: 0; }
/* Adressbuch: Leiste eingeklappt */
body[wm-sidebar-collapsed] { --booksSplitter-width: 56px !important; --ab-pane-min-width: 56px !important; }
body[wm-sidebar-collapsed] #booksSplitter { display: none !important; }
body[wm-sidebar-collapsed] #booksPaneHeaderBar { flex-direction: column !important; align-items: center !important; padding-inline: 0 !important; }
body[wm-sidebar-collapsed] #booksPaneHeaderBar > :not(.wm-pane-toggle, #booksPaneCreateContact) { display: none !important; }
body[wm-sidebar-collapsed] #booksPaneCreateContact { font-size: 0 !important; min-width: 36px !important; padding-inline: 10px !important; }
body[wm-sidebar-collapsed] #books :is(.bookRow-name, .listRow-name, .bookRow-menu, .listRow-menu, .twisty) { display: none !important; }
body[wm-sidebar-collapsed] #books :is(.bookRow-container, .listRow-container) { justify-content: center !important; padding-inline: 0 !important; margin-inline: 0 !important; }
body[wm-sidebar-collapsed] :is(.books-pane-bottom, #cardCount) { display: none !important; }/* Mail-Liste ausgeblendet (senkrechtes Layout): Lesebereich bekommt den Platz */
body.layout-vertical:not(.account-central)[wm-threads-collapsed] :is(#threadPane, #messagePaneSplitter) { display: none !important; }
body.layout-vertical:not(.account-central)[wm-threads-collapsed] {
  grid-template-columns: minmax(auto, var(--folderPaneSplitter-width)) min-content 0 0 minmax(auto, 1fr) !important;
}
/* Ziehgriff zwischen Entwurf und Mail in der Split-Ansicht */
#wmSplitHandle { display: none; }
#messagePane[wm-composing][wm-split] > #wmSplitHandle {
  display: block; order: 2; flex: 0 0 6px; cursor: col-resize;
  background-color: var(--wm-border, var(--splitter-color));
}
#messagePane[wm-composing][wm-split] > #wmSplitHandle:hover { background-color: var(--wm-accent-text, var(--selected-item-color)); }
#header-view-toolbar { flex-wrap: nowrap !important; }
#header-view-toolbar > [wm-overflow], #composeToolbar2 > [wm-overflow] { display: none !important; }
#wmComposeMore { display: none !important; }
#composeToolbar2[wm-has-overflow] > #wmComposeMore { display: inline-flex !important; order: 100; list-style-image: var(--icon-kebab); }
#wmComposeMore > .toolbarbutton-menu-dropmarker { display: none; }
#spacesToolbar [wm-overflow] { display: none !important; }
#wmSpacesMore { display: none; }
#spacesToolbar[wm-dynamic] #settingsButton { display: none !important; }
#spacesToolbar[wm-dynamic] #wmSpacesMore { display: inline-flex; }
#wmSpacesMore > img { content: var(--icon-kebab); }
#wmDiscard { margin-inline-start: 8px; }
/* Schmaler Entwurf (z. B. Split-Ansicht): nur Symbole, Formatleiste bricht um */
@media (max-width: 760px) {
  #composeToolbar2 toolbarbutton:not(#button-send, #wmDiscard) .toolbarbutton-text { display: none !important; }
  #FormatToolbar { flex-wrap: wrap !important; }
  #composeToolbar2 :is(#button-send, #wmDiscard) { flex-shrink: 0 !important; min-width: max-content !important; }
  #composeToolbar2 :is(#button-send, #wmDiscard) .toolbarbutton-text { overflow: visible !important; text-overflow: clip !important; }
}
`;
const DOCK_CSS_URI = "data:text/css;charset=utf-8," + encodeURIComponent(DOCK_CSS);
const styledDocs = new WeakSet();

function addDockStyles(win) {
  try {
    if (!win || !win.document || styledDocs.has(win.document)) return;
    styledDocs.add(win.document);
    win.windowUtils.loadSheetUsingURIString(DOCK_CSS_URI, win.windowUtils.AUTHOR_SHEET);
  } catch (e) {
    log("addDockStyles", e);
  }
}

function mainWindow() {
  return Services.wm.getMostRecentWindow("mail:3pane");
}

function currentAbout3() {
  const main = mainWindow();
  const tabmail = main && main.document.getElementById("tabmail");
  return (tabmail && tabmail.currentAbout3Pane) || null;
}

// ---------- Startseite, wenn der Lesebereich leer ist ----------
function paneIsEmpty(pane) {
  return pane.webBrowser.hidden && pane.messageBrowser.hidden && pane.multiMessageBrowser.hidden;
}

function showStartIfEmpty(about3) {
  try {
    const pane = about3.document.getElementById("messagePane");
    if (!pane || !pane.webBrowser || (embed && embed.about3 == about3)) return;
    if (paneIsEmpty(pane) && Services.prefs.getBoolPref("mailnews.start_page.enabled", true)) {
      pane.showStartPage();
    }
  } catch (e) {
    log("showStartIfEmpty", e);
  }
}

// ---------- heise-Leiste: zwischen den Startseiten umschalten ----------
// Links auf den Seiten öffnet Thunderbird selbst im Standardbrowser
// (der Lesebereich ist ein "single-page"-Browser).
const SITES = [
  { label: "heise online", url: "https://www.heise.de/" },
  { label: "Developer", url: "https://www.heise.de/developer/" },
  { label: "Security", url: "https://www.heise.de/security/" },
  { label: "Make", url: "https://www.heise.de/make/" },
];

function addSiteBar(about3, pane) {
  const doc = about3.document;
  if (doc.getElementById("wmSiteBar")) return;
  const bar = doc.createElementNS(HTML_NS, "div");
  bar.id = "wmSiteBar";
  bar.hidden = true;
  for (const site of SITES) {
    const b = doc.createElementNS(HTML_NS, "button");
    b.className = "wm-site";
    b.textContent = site.label;
    b.dataset.url = site.url;
    b.addEventListener("click", () => {
      Services.prefs.setStringPref("mailnews.start_page.url", site.url);
      pane.showStartPage();
      updateSiteBar(about3);
    });
    bar.append(b);
  }
  pane.prepend(bar);
}

function updateSiteBar(about3) {
  try {
    const doc = about3.document;
    const pane = doc.getElementById("messagePane");
    const bar = doc.getElementById("wmSiteBar");
    if (!pane || !bar) return;
    bar.hidden = pane.webBrowser.hidden || !!(embed && embed.about3 == about3);
    const current = Services.prefs.getStringPref("mailnews.start_page.url", "");
    for (const b of bar.children) b.classList.toggle("active", b.dataset.url == current);
  } catch (e) {
    log("updateSiteBar", e);
  }
}

// ---------- Leiste Mail/Kalender/... unten (nur mit dem Theme) ----------
// Das Theme legt die Leiste waagerecht unten links ab, Breite = --wm-pane-width.
// Hier folgt die Breite der linken Leiste des aktiven Tabs (Ordner, Kalender,
// Adressbücher). Passt nicht alles hinein, wandern Knöpfe in ein "⋯"-Menü.
const OVERFLOW_ORDER = ["chatButton", "tasksButton", "addressBookButton", "calendarButton", "mailButton"];
const MIN_BAR = 56;
let barTimer = null;
let lastBar = "";
const buttonWidths = new Map();

function leftPaneWidth(main) {
  const tabmail = main.document.getElementById("tabmail");
  const tab = tabmail && tabmail.currentTabInfo;
  if (!tab || !tab.mode) return null;
  let el = null;
  try {
    switch (tab.mode.name) {
      case "mail3PaneTab":
        el = tabmail.currentAbout3Pane && tabmail.currentAbout3Pane.document.getElementById("folderPane");
        break;
      case "calendar":
      case "tasks":
        el = main.document.getElementById("calSidebar");
        break;
      case "addressBookTab":
        el = tab.browser && tab.browser.contentDocument && tab.browser.contentDocument.getElementById("booksPane");
        break;
      case "chat":
        el = main.document.getElementById("listPaneBox");
        break;
    }
  } catch (e) {}
  if (!el) return null;
  const w = el.getBoundingClientRect().width;
  return w > 0 ? w : 0;
}

function ensureMoreButton(main, bar) {
  const doc = main.document;
  let more = doc.getElementById("wmSpacesMore");
  if (more) return more;
  const top = bar.querySelector(".spaces-toolbar-top-container");
  if (!top) return null;
  more = doc.createElementNS(HTML_NS, "button");
  more.id = "wmSpacesMore";
  more.className = "spaces-toolbar-button";
  more.title = "Mehr";
  more.append(doc.createElementNS(HTML_NS, "img"));
  const popup = doc.createXULElement("menupopup");
  popup.id = "wmSpacesMorePopup";
  (doc.getElementById("mainPopupSet") || doc.documentElement).append(popup);
  more.addEventListener("click", () => {
    popup.replaceChildren();
    const addItem = btn => {
      const item = doc.createXULElement("menuitem");
      item.setAttribute("label", btn.title || btn.getAttribute("aria-label") || btn.id);
      item.addEventListener("command", () => btn.click());
      popup.append(item);
    };
    // Erst was nicht mehr in die Leiste passt, dann Einstellungen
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
  return more;
}

function updateSpacesBar() {
  try { syncSidebarWidth(); } catch (e) {}
  try { updateHeaderOverflow(currentAbout3()); } catch (e) {}
  try {
    const main = mainWindow();
    if (!main) return;
    const doc = main.document;
    const bar = doc.getElementById("spacesToolbar");
    if (!bar || bar.hidden) return;
    addDockStyles(main);
    const root = doc.documentElement;
    // Nur wenn das Theme die Leiste unten waagerecht anzeigt
    if (main.getComputedStyle(bar).flexDirection != "row") {
      if (root.style.getPropertyValue("--wm-pane-width")) root.style.removeProperty("--wm-pane-width");
      for (const b of bar.querySelectorAll("[wm-overflow]")) b.removeAttribute("wm-overflow");
      bar.removeAttribute("wm-has-overflow");
      bar.removeAttribute("wm-dynamic");
      return;
    }
    const pane = leftPaneWidth(main);
    if (pane === null) return; // anderer Tab: letzte Breite behalten
    const width = Math.max(MIN_BAR, Math.round(pane));
    bar.setAttribute("wm-dynamic", "true");
    ensureMoreButton(main, bar);
    const buttons = [...bar.querySelectorAll(".spaces-toolbar-button")].filter(b => !["wmSpacesMore", "collapseButton", "settingsButton"].includes(b.id) && !b.hidden &&
      (b.hasAttribute("wm-overflow") || main.getComputedStyle(b).display != "none")); // per CSS ausgeblendete (z. B. Chat) nicht mitzählen
    for (const b of buttons) {
      if (!b.hasAttribute("wm-overflow") && b.offsetWidth) buttonWidths.set(b.id, b.offsetWidth + 2);
    }
    const key = width + ":" + buttons.length;
    if (key == lastBar) return;
    lastBar = key;
    root.style.setProperty("--wm-pane-width", width + "px");
    // Was passt hinein? Innenabstand der Leiste 16px, Kebab-Menü ca. 40px
    const need = b => buttonWidths.get(b.id) || 40;
    let total = 16 + 40 + buttons.reduce((s, b) => s + need(b), 0);
    const hide = new Set();
    if (total > width) {
      for (const id of OVERFLOW_ORDER) {
        if (total <= width) break;
        const b = buttons.find(x => x.id == id);
        if (b) { hide.add(b); total -= need(b); }
      }
    }
    for (const b of buttons) b.toggleAttribute("wm-overflow", hide.has(b));
    bar.toggleAttribute("wm-has-overflow", hide.size > 0);
  } catch (e) {
    log("updateSpacesBar", e);
  }
}

// ---------- Kopfzeile einer Mail: kein Umbruch, Überlauf ins "Mehr"-Menü ----------
// Reihenfolge, in der Knöpfe bei Platzmangel ins Menü wandern.
const HEADER_OVERFLOW = [
  "starMessageButton", "hdrJunkButton", "hdrArchiveButton", "hdrTrashButton", "hdrForwardButton",
  "hdrFollowupButton", "hdrReplyListButton", "hdrReplyAllButton", "hdrSmartReplyButton", "hdrReplyToSenderButton",
];
const COMPOSE_OVERFLOW = [
  "button-contacts", "button-encryption-options", "button-encryption", "spellingButton", "button-save", "button-attach",
];

function toolbarLabel(el) {
  if (el.localName == "toolbaritem") {
    const inner = [...el.querySelectorAll("toolbarbutton")].find(b => !b.hidden);
    return inner ? toolbarLabel(inner) : el.getAttribute("label") || el.id;
  }
  return el.getAttribute("label") || el.getAttribute("tooltiptext") || el.id;
}

function toolbarCommand(el) {
  const target = el.localName == "toolbaritem" ? [...el.querySelectorAll("toolbarbutton")].find(b => !b.hidden) : el;
  if (!target) return;
  if (typeof target.doCommand == "function") target.doCommand();
  else target.click();
}

// Menüeinträge für ausgeblendete Knöpfe oben in ein Popup einfügen.
function fillOverflowItems(doc, popup, bar) {
  for (const old of popup.querySelectorAll(".wm-overflow-item")) old.remove();
  const hidden = [...bar.querySelectorAll(":scope > [wm-overflow]")];
  if (!hidden.length) return;
  const first = popup.firstElementChild;
  for (const el of hidden) {
    const item = doc.createXULElement("menuitem");
    item.className = "wm-overflow-item";
    item.setAttribute("label", toolbarLabel(el));
    item.addEventListener("command", () => toolbarCommand(el));
    popup.insertBefore(item, first);
  }
  if (first) {
    const sep = doc.createXULElement("menuseparator");
    sep.className = "wm-overflow-item";
    popup.insertBefore(sep, first);
  }
}

// Knöpfe einer Leiste ausblenden, bis alles in eine Zeile passt (Reihenfolge = order).
// Misst immer mit allen Knöpfen sichtbar (innerhalb eines Durchlaufs, ohne Flackern).
function overflowToolbar(win, bar, avail, order, reserve) {
  const items = [...bar.children].filter(el =>
    !["menupopup", "toolbarspring", "toolbarspacer"].includes(el.localName) && !el.hidden &&
    el.id != "wmComposeMore" &&
    (el.hasAttribute("wm-overflow") || win.getComputedStyle(el).display != "none"));
  const key = Math.round(avail) + "|" + items.map(el => el.id).join(",");
  if (bar.__wmKey == key) return;
  bar.__wmKey = key;
  for (const el of items) el.removeAttribute("wm-overflow");
  const width = new Map(items.map(el => [el, Math.ceil(el.getBoundingClientRect().width) + 4]));
  let total = [...width.values()].reduce((s, w) => s + w, 0);
  const hide = new Set();
  for (const id of order) {
    if (total + (hide.size ? reserve : 0) <= avail) break;
    const el = items.find(x => x.id == id);
    if (el) { hide.add(el); total -= width.get(el); }
  }
  for (const el of hide) el.setAttribute("wm-overflow", "true");
  bar.toggleAttribute("wm-has-overflow", hide.size > 0);
}

// Kopfzeile einer Mail: Überlauf ins vorhandene "Mehr"-Menü (⋮)
function updateHeaderOverflow(about3) {
  try {
    const pane = about3 && about3.document.getElementById("messagePane");
    if (!pane || !pane.messageBrowser || pane.messageBrowser.hidden) return;
    const doc = pane.messageBrowser.contentDocument;
    const bar = doc && doc.getElementById("header-view-toolbar");
    const row = doc && doc.getElementById("headerSenderToolbarContainer");
    if (!bar || !row || row.clientWidth < 100) return;
    const win = doc.defaultView;
    addDockStyles(win);
    const popup = doc.getElementById("otherActionsPopup");
    if (popup && !popup.__wmHooked) {
      popup.__wmHooked = true;
      popup.addEventListener("popupshowing", e => { if (e.target == popup) fillOverflowItems(doc, popup, bar); });
    }
    overflowToolbar(win, bar, row.clientWidth - 12, HEADER_OVERFLOW, 0);
  } catch (e) {
    log("updateHeaderOverflow", e);
  }
}

// Verfassen: eigenes ⋮-Menü am Ende der Leiste
function updateComposeOverflow(win) {
  try {
    const doc = win.document;
    const bar = doc.getElementById("composeToolbar2");
    if (!bar || bar.clientWidth < 100) return;
    let more = doc.getElementById("wmComposeMore");
    if (!more) {
      more = doc.createXULElement("toolbarbutton");
      more.id = "wmComposeMore";
      more.className = "toolbarbutton-1";
      more.setAttribute("type", "menu");
      more.setAttribute("tooltiptext", "Mehr");
      const popup = doc.createXULElement("menupopup");
      popup.addEventListener("popupshowing", e => { if (e.target == popup) fillOverflowItems(doc, popup, bar); });
      more.append(popup);
      bar.append(more);
    }
    overflowToolbar(win, bar, bar.clientWidth - 24, COMPOSE_OVERFLOW, 40);
  } catch (e) {
    log("updateComposeOverflow", e);
  }
}
// ---------- Linke Leiste (Ordner / Kalender / Adressbücher) und Mail-Liste ein- und ausklappen ----------
// Die linke Leiste hat in allen Bereichen denselben Zustand.
const PREF_SIDEBAR = "extensions.wm-dock.foldersCollapsed";
const PREF_THREADS = "extensions.wm-dock.threadsCollapsed";
const PREF_SPLIT = "extensions.wm-dock.splitRatio";

function sidebarCollapsed() {
  return Services.prefs.getBoolPref(PREF_SIDEBAR, false);
}

function makeToggle(doc, id, glyph, onClick) {
  const b = doc.createElementNS(HTML_NS, "button");
  b.id = id;
  b.className = "wm-pane-toggle";
  b.textContent = glyph;
  b.addEventListener("click", onClick);
  return b;
}

function toggleSidebar() {
  Services.prefs.setBoolPref(PREF_SIDEBAR, !sidebarCollapsed());
  sidebarSynced = false; // nach dem Aufklappen gemeinsame Breite wiederherstellen
  applyAllSidebars();
}

function sidebarTitle() {
  return sidebarCollapsed() ? "Leiste aufklappen" : "Leiste einklappen";
}

// Mail-Tab
function applyPaneState(about3) {
  try {
    const doc = about3.document;
    if (!doc.body) return; // Seite lädt noch
    const threads = Services.prefs.getBoolPref(PREF_THREADS, false);
    doc.body.toggleAttribute("wm-sidebar-collapsed", sidebarCollapsed());
    doc.body.toggleAttribute("wm-threads-collapsed", threads);
    const f = doc.getElementById("wmToggleFolders");
    const t = doc.getElementById("wmToggleThreads");
    if (f) f.title = sidebarTitle();
    if (t) t.title = threads ? "Mail-Liste einblenden" : "Mail-Liste ausblenden";
  } catch (e) {
    log("applyPaneState", e);
  }
}

function addPaneToggles(about3) {
  const doc = about3.document;
  const header = doc.getElementById("folderPaneHeaderBar");
  if (!header || doc.getElementById("wmToggleFolders")) return;
  const threads = makeToggle(doc, "wmToggleThreads", "\uE8FD", () => {
    Services.prefs.setBoolPref(PREF_THREADS, !Services.prefs.getBoolPref(PREF_THREADS, false));
    applyPaneState(about3);
  });
  const folders = makeToggle(doc, "wmToggleFolders", "\uE700", toggleSidebar);
  threads.style.order = 10; // Kopfzeile ist "row-reverse": höchste Zahl = ganz links
  folders.style.order = 11;
  header.append(threads, folders);
  applyPaneState(about3);
}

// Kalender (im Hauptfenster)
function applyCalendarState(main) {
  try {
    const doc = main.document;
    const side = doc.getElementById("calSidebar");
    if (!side) return;
    addDockStyles(main);
    let btn = doc.getElementById("wmToggleCalSidebar");
    if (!btn) {
      btn = makeToggle(doc, "wmToggleCalSidebar", "\uE700", toggleSidebar);
      side.prepend(btn);
    }
    btn.title = sidebarTitle();
    doc.documentElement.toggleAttribute("wm-sidebar-collapsed", sidebarCollapsed());
  } catch (e) {
    log("applyCalendarState", e);
  }
}

// Adressbuch-Tab(s)
function applyAddressBookState(abWin) {
  try {
    const doc = abWin.document;
    const header = doc.getElementById("booksPaneHeaderBar");
    if (!header || doc.readyState != "complete") return;
    addDockStyles(abWin);
    let btn = doc.getElementById("wmToggleBooks");
    if (!btn) {
      btn = makeToggle(doc, "wmToggleBooks", "\uE700", toggleSidebar);
      header.prepend(btn);
    }
    btn.title = sidebarTitle();
    doc.body.toggleAttribute("wm-sidebar-collapsed", sidebarCollapsed());
  } catch (e) {
    log("applyAddressBookState", e);
  }
}

// Gemeinsame Breite der linken Leiste in allen Bereichen.
// Gemessen wird nur im aktiven Bereich (dort zieht der Nutzer); alle anderen
// bekommen die gespeicherte Breite. Nach einem Bereichswechsel zuerst setzen.
const PREF_SIDEBAR_WIDTH = "extensions.wm-dock.sidebarWidth";
const SIDEBAR_MIN = 180;
let lastSidebarTab = null;
let sidebarSynced = false;

function setPaneWidth(tab, main, w) {
  try {
    const px = w + "px";
    switch (tab.mode && tab.mode.name) {
      case "mail3PaneTab": {
        // Über die Ziehleiste setzen, sonst setzt Thunderbird die Breite zurück
        const sp = tab.chromeBrowser && tab.chromeBrowser.contentDocument && tab.chromeBrowser.contentDocument.getElementById("folderPaneSplitter");
        if (sp && Math.round(sp.width || 0) != w) sp.width = w;
        break;
      }
      case "calendar":
      case "tasks": {
        const side = main.document.getElementById("calSidebar");
        if (side && side.style.width != px) { side.style.width = px; side.setAttribute("width", w); }
        break;
      }
      case "addressBookTab": {
        const sp = tab.browser && tab.browser.contentDocument && tab.browser.contentDocument.getElementById("booksSplitter");
        if (sp && Math.round(sp.width || 0) != w) sp.width = w;
        break;
      }
    }
  } catch (e) {
    log("setPaneWidth", e);
  }
}

function syncSidebarWidth() {
  try {
    if (sidebarCollapsed()) return;
    const main = mainWindow();
    const tabmail = main && main.document.getElementById("tabmail");
    const current = tabmail && tabmail.currentTabInfo;
    if (!current) return;
    let pref = Services.prefs.getIntPref(PREF_SIDEBAR_WIDTH, 0);
    const measured = leftPaneWidth(main);
    if (current != lastSidebarTab) {
      lastSidebarTab = current;
      sidebarSynced = false;
    }
    if (!pref && measured >= 100) {
      pref = Math.max(SIDEBAR_MIN, Math.round(measured));
      Services.prefs.setIntPref(PREF_SIDEBAR_WIDTH, pref);
    }
    if (!pref) return;
    if (!sidebarSynced) {
      // Erst die gemeinsame Breite herstellen (Thunderbird stellt beim Laden
      // seine eigene wieder her); Abweichungen davor sind keine Nutzeränderung.
      if (measured && Math.abs(measured - pref) <= 1) sidebarSynced = true;
      else setPaneWidth(current, main, pref);
    } else if (measured && measured >= 100 && Math.abs(measured - pref) > 1) {
      // Nutzer hat gezogen -> neue gemeinsame Breite
      pref = Math.max(SIDEBAR_MIN, Math.round(measured));
      Services.prefs.setIntPref(PREF_SIDEBAR_WIDTH, pref);
    }

    for (const tab of tabmail.tabInfo) {
      if (tab != current) setPaneWidth(tab, main, pref);
    }
    // Kalender teilt sich die Leiste zwischen "calendar" und "tasks"
    if (current.mode && !["calendar", "tasks"].includes(current.mode.name)) {
      setPaneWidth({ mode: { name: "calendar" } }, main, pref);
    }
  } catch (e) {
    log("syncSidebarWidth", e);
  }
}

function applyAllSidebars() {
  const main = mainWindow();
  if (!main) return;
  applyCalendarState(main);
  const tabmail = main.document.getElementById("tabmail");
  if (!tabmail) return;
  for (const tab of tabmail.tabInfo) {
    try {
      if (tab.mode && tab.mode.name == "mail3PaneTab" && tab.chromeBrowser && tab.chromeBrowser.contentWindow) {
        applyPaneState(tab.chromeBrowser.contentWindow);
      } else if (tab.mode && tab.mode.name == "addressBookTab" && tab.browser && tab.browser.contentWindow) {
        applyAddressBookState(tab.browser.contentWindow);
      }
    } catch (e) {}
  }
  lastBar = ""; // Leiste unten neu berechnen
}

// ---------- Ziehgriff der Split-Ansicht ----------
function addSplitHandle(about3, pane) {
  const doc = about3.document;
  doc.getElementById("wmSplitHandle")?.remove();
  const handle = doc.createElementNS(HTML_NS, "div");
  handle.id = "wmSplitHandle";
  handle.title = "Ziehen zum Ändern der Breite";
  pane.style.setProperty("--wm-split-ratio", Services.prefs.getStringPref(PREF_SPLIT, "50%"));
  handle.addEventListener("pointerdown", e => {
    e.preventDefault();
    handle.setPointerCapture(e.pointerId);
    const move = ev => {
      const r = pane.getBoundingClientRect();
      const ratio = Math.min(0.8, Math.max(0.2, (ev.clientX - r.left) / r.width));
      pane.style.setProperty("--wm-split-ratio", (ratio * 100).toFixed(1) + "%");
    };
    const up = ev => {
      handle.releasePointerCapture(ev.pointerId);
      handle.removeEventListener("pointermove", move);
      handle.removeEventListener("pointerup", up);
      Services.prefs.setStringPref(PREF_SPLIT, pane.style.getPropertyValue("--wm-split-ratio"));
    };
    handle.addEventListener("pointermove", move);
    handle.addEventListener("pointerup", up);
  });
  pane.append(handle);
}

// ---------- "Schließen" in der Kopfzeile einer geöffneten Mail ----------
// Hebt die Auswahl auf -> Lesebereich leer -> Startseite (heise).
function closeMessage(about3) {
  try {
    about3.threadTree.selectedIndices = [];
  } catch (e) {
    log("closeMessage", e);
  }
}

function ensureMessageCloseButton(about3, pane) {
  try {
    const doc = pane.messageBrowser && pane.messageBrowser.contentDocument;
    if (!doc || doc.readyState != "complete" || doc.getElementById("wmCloseMessage")) return;
    const bar = doc.getElementById("header-view-toolbar");
    if (!bar) return;
    addDockStyles(doc.defaultView);
    const b = doc.createXULElement("toolbarbutton");
    b.id = "wmCloseMessage";
    b.className = "toolbarbutton-1 message-header-view-button";
    b.setAttribute("label", "Schließen");
    b.setAttribute("tooltiptext", "Mail schließen");
    b.addEventListener("command", () => closeMessage(about3));
    bar.appendChild(b);
  } catch (e) {
    log("ensureMessageCloseButton", e);
  }
}

function patchPane(about3) {
  const pane = about3.document.getElementById("messagePane");
  if (!pane || patchedPanes.has(pane) || typeof pane.displayMessage != "function") return;
  patchedPanes.add(pane);
  about3.document.documentElement.setAttribute("wm-dynamic-bar", "true"); // Theme: Ordnerleiste darf schmaler werden
  addDockStyles(about3);
  addSiteBar(about3, pane);
  addPaneToggles(about3);
  for (const name of ["displayMessage", "displayMessages", "clearAll", "displayWebPage", "clearWebPage"]) {
    const orig = pane[name];
    pane[name] = function (...args) {
      const result = orig.apply(this, args);
      // Split-Ansicht: Mail angeklickt, während ein Entwurf offen ist -> daneben zeigen
      if (embed && embed.about3 == about3 && ["displayMessage", "displayMessages", "clearAll"].includes(name)) {
        const shown = !pane.messageBrowser.hidden || !pane.multiMessageBrowser.hidden;
        pane.toggleAttribute("wm-split", name != "clearAll" && shown);
      }
      about3.setTimeout(() => {
        showStartIfEmpty(about3);
        updateSiteBar(about3);
      }, 0);
      return result;
    };
  }
  showStartIfEmpty(about3);
  updateSiteBar(about3);
}

function patchAllPanes() {
  const main = mainWindow();
  const tabmail = main && main.document.getElementById("tabmail");
  if (!tabmail) return;
  applyAllSidebars();
  for (const tab of tabmail.tabInfo) {
    const w = tab.chromeBrowser && tab.chromeBrowser.contentWindow;
    if (tab.mode && tab.mode.name == "mail3PaneTab" && w && w.document.readyState == "complete") {
      patchPane(w);
      applyPaneState(w);
      const pane = w.document.getElementById("messagePane");
      if (pane) ensureMessageCloseButton(w, pane);
    }
  }
}

// ---------- Verfassen im Lesebereich ----------
function removeEmbed() {
  if (!embed) return;
  const { about3, frame, pendingArgs } = embed;
  embed = null;
  try {
    const pane = about3.document.getElementById("messagePane");
    frame.remove(); // löst ComposeUnload im eingebetteten Fenster aus
    pane.removeAttribute("wm-composing");
    pane.removeAttribute("wm-split");
    about3.document.getElementById("wmSplitHandle")?.remove();
    // Gewählte Mail wieder anzeigen, sonst Startseite.
    if (about3.gDBView && about3.gDBView.numSelected > 0) {
      about3.threadTree.dispatchEvent(new about3.CustomEvent("select"));
    } else {
      showStartIfEmpty(about3);
    }
    updateSiteBar(about3);
  } catch (e) {
    log("removeEmbed", e);
  }
  // Wartete eine neue Nachricht darauf, dass der alte Entwurf gespeichert ist?
  if (pendingArgs) {
    about3.setTimeout(() => {
      if (!embed) startEmbed(pendingArgs);
    }, 0);
  }
}

// Zum Mail-Tab mit dem eingebetteten Entwurf wechseln und hineinspringen.
function focusEmbed() {
  if (!embed) return;
  try {
    const main = mainWindow();
    const tabmail = main.document.getElementById("tabmail");
    const tab = tabmail.tabInfo.find(t => t.chromeBrowser && t.chromeBrowser.contentWindow == embed.about3);
    if (tab && tabmail.currentTabInfo != tab) tabmail.switchToTab(tab);
    main.focus();
    embed.frame.focus();
    const w = embed.win;
    if (w) {
      // Leeres "An" -> dorthin, sonst in den Text
      const to = w.document.querySelector(".address-row:not(.hidden) .address-input");
      const hasRecipients = w.document.querySelector(".address-pill");
      if (to && !hasRecipients) to.focus();
      else w.document.getElementById("messageEditor")?.contentWindow?.focus();
    }
  } catch (e) {
    log("focusEmbed", e);
  }
}

// Neue Verfassen-Anfrage, während schon ein Entwurf eingebettet ist.
// Neue Nachricht + offene neue Nachricht -> dorthin springen.
// Sonst ersetzen: unverändert sofort, verändert mit Thunderbirds Frage
// (Speichern -> nach dem Speichern ersetzen, Verwerfen -> sofort, Abbrechen -> bleiben).
function isPlainNew(args) {
  const p = args[0];
  if (!(p instanceof Ci.nsIMsgComposeParams)) return false;
  if (p.type != Ci.nsIMsgCompType.New || p.originalMsgURI) return false;
  const f = p.composeFields;
  return !f || (!f.to && !f.cc && !f.bcc && !f.subject && !f.body && !(f.attachments && f.attachments.hasMoreElements && f.attachments.hasMoreElements()));
}

function requestEmbed(args) {
  if (!embed) return startEmbed(args);
  const w = embed.win;
  // Noch beim Laden, oder neue Nachricht + offene neue Nachricht -> hinspringen
  if (!w || (isPlainNew(args) && w.gComposeType == Ci.nsIMsgCompType.New)) {
    log("Neue Nachricht: zur offenen springen");
    focusEmbed();
    return true;
  }
  focusEmbed();
  let canClose = true;
  try {
    if (w && typeof w.ComposeCanClose == "function") canClose = w.ComposeCanClose();
  } catch (e) {
    log("ComposeCanClose", e);
  }
  if (!canClose) {
    if (w && w.gCloseWindowAfterSave) {
      // Wird gespeichert und danach geschlossen -> dann die neue öffnen
      embed.pendingArgs = args;
      log("Entwurf wird gespeichert, neue Nachricht folgt");
    } else {
      log("Ersetzen abgebrochen");
    }
    return true;
  }
  log("Entwurf ersetzt");
  try {
    if (w && w.MsgComposeCloseWindow) w.MsgComposeCloseWindow(); // ruft removeEmbed
  } catch (e) {
    log("ersetzen", e);
  }
  removeEmbed();
  return startEmbed(args);
}

// "Verwerfen" wie bei Windows Mail: schließt ohne zu speichern.
// Fragt nach, wenn schon etwas geschrieben wurde. Ein bearbeiteter
// vorhandener Entwurf bleibt erhalten; nur ein in dieser Sitzung
// automatisch gespeicherter Entwurf wird wieder gelöscht.
function discard(win) {
  try {
    const changed = win.gContentChanged || (win.gMsgCompose && win.gMsgCompose.bodyModified);
    if (changed) {
      const ps = Services.prompt;
      const flags = ps.BUTTON_POS_0 * ps.BUTTON_TITLE_IS_STRING + ps.BUTTON_POS_1 * ps.BUTTON_TITLE_CANCEL + ps.BUTTON_POS_1_DEFAULT;
      const choice = ps.confirmEx(win, "Verwerfen", "Diese Nachricht verwerfen? Der Text geht verloren.", flags, "Verwerfen", null, null, null, {});
      if (choice != 0) return;
    }
    const editingDraft = win.gComposeType == Ci.nsIMsgCompType.Draft || win.gComposeType == Ci.nsIMsgCompType.Template;
    if (!editingDraft && win.gMsgCompose && win.gMsgCompose.compFields.draftId) {
      win.RemoveDraft();
    }
    win.SetContentAndBodyAsUnmodified();
  } catch (e) {
    log("Verwerfen", e);
  }
  win.MsgComposeCloseWindow();
}

function addDiscardButton(win) {
  const doc = win.document;
  const bar = doc.getElementById("composeToolbar2");
  if (!bar || doc.getElementById("wmDiscard")) return;
  const b = doc.createXULElement("toolbarbutton");
  b.id = "wmDiscard";
  b.className = "toolbarbutton-1";
  b.setAttribute("label", "Verwerfen");
  b.setAttribute("tooltiptext", "Nachricht verwerfen");
  b.addEventListener("command", () => discard(win));
  bar.appendChild(b);
}

function onComposeLoaded(win) {
  addDockStyles(win);
  addDiscardButton(win);
  updateComposeOverflow(win);
  win.setTimeout(() => updateComposeOverflow(win), 300);
  win.addEventListener("resize", () => updateComposeOverflow(win));
  // Thunderbird schließt das Verfassen über window.close() bzw.
  // MsgComposeCloseWindow(). In einem eingebetteten Bereich wirkt
  // window.close() nicht, daher umleiten.
  const origClose = win.MsgComposeCloseWindow;
  win.MsgComposeCloseWindow = function () {
    try { if (origClose) origClose.call(win); } catch (e) { log("MsgComposeCloseWindow", e); }
    removeEmbed();
  };
  win.close = () => removeEmbed();
  win.document.documentElement.setAttribute("wm-embedded", "true");
  log("Verfassen eingebettet");
}

// Verfassen im Lesebereich starten (args wie window.arguments). true = übernommen.
function canEmbed() {
  const about3 = currentAbout3();
  if (!about3) return null; // kein Mail-Tab aktiv -> normales Fenster
  const pane = about3.document.getElementById("messagePane");
  // Lesebereich muss sichtbar sein (nicht z. B. die Kontoseite oder zugeklappt)
  return pane && pane.getBoundingClientRect().width > 100 ? about3 : null;
}

function startEmbed(args) {
  const about3 = canEmbed();
  if (!about3) return false;
  const pane = about3.document.getElementById("messagePane");
  const frame = about3.document.createElementNS(HTML_NS, "iframe");
  frame.id = "wmComposeFrame";
  embed = { about3, frame, args, win: null };
  pane.setAttribute("wm-composing", "true");
  pane.removeAttribute("wm-split"); // neue Nachricht: zuerst nur der Entwurf
  pane.append(frame);
  addSplitHandle(about3, pane);
  frame.addEventListener("load", () => {
    if (embed && embed.frame == frame && frame.contentWindow) onComposeLoaded(frame.contentWindow);
  }, true);
  frame.setAttribute("src", COMPOSE_URL);
  return true;
}

// 1. Weg (bevorzugt): den Aufruf "Verfassen öffnen" selbst abfangen, dann
//    entsteht gar kein Fenster. Für die Fälle, in denen Thunderbird nur
//    Parameter zusammenstellt (neu, antworten, als Anhang weiterleiten).
const SIMPLE_TYPES = new Set([
  Ci.nsIMsgCompType.New,
  Ci.nsIMsgCompType.Reply,
  Ci.nsIMsgCompType.ReplyAll,
  Ci.nsIMsgCompType.ReplyToSender,
  Ci.nsIMsgCompType.ReplyToGroup,
  Ci.nsIMsgCompType.ReplyToSenderAndGroup,
  Ci.nsIMsgCompType.ReplyToList,
  Ci.nsIMsgCompType.ForwardAsAttachment,
]);
let realCompose = null;

function composeWindowDirect(url, hdr, uri, type, format, identity, from, msgWindow, selection, autodetect) {
  log("OpenComposeWindow abgefangen, Typ", type, "uri", uri);
  try {
    const plain = SIMPLE_TYPES.has(type) &&
      !(type == Ci.nsIMsgCompType.New && uri) && // neu an Newsgroup
      !(selection && !selection.isCollapsed); // Antwort nur mit markiertem Text
    if (plain && (embed || canEmbed())) {
      const params = Cc["@mozilla.org/messengercompose/composeparams;1"].createInstance(Ci.nsIMsgComposeParams);
      params.type = type;
      params.format = format;
      if (identity) params.identity = identity;
      if (uri) params.originalMsgURI = uri;
      if (hdr) params.origMsgHdr = hdr;
      if ("autodetectCharset" in params) params.autodetectCharset = !!autodetect;
      const fields = Cc["@mozilla.org/messengercompose/composefields;1"].createInstance(Ci.nsIMsgCompFields);
      if (from) fields.from = from;
      params.composeFields = fields;
      if (requestEmbed([params])) {
        log("Verfassen direkt eingebettet, Typ", type);
        return;
      }
    }
  } catch (e) {
    log("composeWindowDirect", e);
  }
  return realCompose.OpenComposeWindow(url, hdr, uri, type, format, identity, from, msgWindow, selection, autodetect);
}

function composeWithParamsDirect(chrome, params) {
  try {
    if ((embed || canEmbed()) && requestEmbed([params])) {
      log("Verfassen direkt eingebettet (Parameter)");
      return;
    }
  } catch (e) {
    log("composeWithParamsDirect", e);
  }
  return realCompose.OpenComposeWindowWithParams(chrome, params);
}

function patchComposeService() {
  const { MailServices } = ChromeUtils.importESModule("resource:///modules/MailServices.sys.mjs");
  realCompose = MailServices.compose;
  // Hüllobjekt: alles wird an den echten Dienst weitergereicht, nur die
  // beiden Öffnen-Aufrufe gehen über uns. (Ein Proxy geht hier nicht, die
  // XPCOM-Methoden sind nicht konfigurierbar.)
  const wrapper = {};
  for (const key in realCompose) {
    if (key == "OpenComposeWindow" || key == "OpenComposeWindowWithParams") continue;
    let v;
    try { v = realCompose[key]; } catch (e) { continue; }
    if (typeof v == "function") {
      wrapper[key] = v.bind(realCompose);
    } else {
      Object.defineProperty(wrapper, key, {
        get: () => realCompose[key],
        set: x => { realCompose[key] = x; },
        enumerable: true,
      });
    }
  }
  wrapper.OpenComposeWindow = composeWindowDirect;
  wrapper.OpenComposeWindowWithParams = composeWithParamsDirect;
  if (!wrapper.QueryInterface) wrapper.QueryInterface = realCompose.QueryInterface.bind(realCompose);
  Object.defineProperty(MailServices, "compose", { value: wrapper, configurable: true, writable: true });
}

function unpatchComposeService() {
  if (!realCompose) return;
  const { MailServices } = ChromeUtils.importESModule("resource:///modules/MailServices.sys.mjs");
  Object.defineProperty(MailServices, "compose", { value: realCompose, configurable: true, writable: true });
  realCompose = null;
}

// 2. Weg (Rest, z. B. Entwurf bearbeiten, inline weiterleiten, mailto von
//    außen): Thunderbird öffnet ein Fenster -> so früh wie möglich schließen
//    und dessen Parameter im Lesebereich verwenden.
function tryIntercept(win) {
  try {
    if (win.__wmChecked) return false;
    let url = "";
    try { url = win.document.documentURI; } catch (e) {}
    const isCompose = url == COMPOSE_URL ||
      (win.arguments && win.arguments[0] instanceof Ci.nsIMsgComposeParams);
    if (!isCompose || !win.arguments) return false;
    win.__wmChecked = true;
    if (!embed && !canEmbed()) return false;
    const args = Array.from(win.arguments);
    try { win.stop(); } catch (e) {}
    win.close();
    requestEmbed(args);
    log("Verfassen-Fenster abgefangen");
    return true;
  } catch (e) {
    log("tryIntercept", e);
    return false;
  }
}

const wwObserver = {
  observe(subject, topic) {
    if (topic != "domwindowopened") return;
    const win = subject;
    if (!tryIntercept(win)) {
      // arguments evtl. noch nicht gesetzt -> beim Parsen nochmal prüfen
      win.addEventListener("DOMContentLoaded", () => tryIntercept(win), { once: true, capture: true });
    }
  },
};

const globalObserver = {
  observe(subject, topic) {

    // Dem eingebetteten Verfassen die Parameter mitgeben (wie bei window.arguments).
    if (topic == "chrome-document-global-created") {
      // Früheste Stelle: das Verfassen-Fenster legt gerade sein Dokument an,
      // es laufen noch keine Skripte und es ist noch nicht sichtbar.
      try {
        if (!subject.frameElement && subject.document && subject.document.documentURI == COMPOSE_URL) {
          let shown = "?";
          try { shown = subject.docShell.treeOwner.QueryInterface(Ci.nsIBaseWindow).visibility; } catch (e) {}
          log("Verfassen-Dokument angelegt, Fenster sichtbar:", shown);
          tryIntercept(subject);
          return;
        }
      } catch (e) {
        log("frueh abfangen", e);
      }
      try {
        if (embed && subject.frameElement && subject.frameElement == embed.frame) {
          Object.defineProperty(subject, "arguments", {
            value: embed.args,
            configurable: true,
          });
          embed.win = subject;
        }
      } catch (e) {
        log("arguments", e);
      }
      return;
    }

    // Beim Beenden ungespeicherten Entwurf nicht verlieren.
    if (topic == "quit-application-requested") {
      try {
        if (embed && embed.win && typeof embed.win.ComposeCanClose == "function") {
          if (!embed.win.ComposeCanClose()) {
            subject.QueryInterface(Ci.nsISupportsPRBool).data = true;
          }
        }
      } catch (e) {
        log("quit", e);
      }
    }
  },
};

const TOPICS = ["chrome-document-global-created", "quit-application-requested"];

this.composeDock = class extends ExtensionCommon.ExtensionAPI {
  onShutdown(isAppShutdown) {
    if (isAppShutdown || !started) return;
    started = false;
    for (const t of TOPICS) {
      try { Services.obs.removeObserver(globalObserver, t); } catch (e) {}
    }
    try { Services.ww.unregisterNotification(wwObserver); } catch (e) {}
    try { unpatchComposeService(); } catch (e) {}
    if (paneTimer) paneTimer.cancel();
    if (barTimer) barTimer.cancel();
    barTimer = null;
    try {
      const doc = mainWindow()?.document;
      if (doc) {
        doc.documentElement.style.removeProperty("--wm-pane-width");
        for (const b of doc.querySelectorAll("[wm-overflow]")) b.removeAttribute("wm-overflow");
        doc.getElementById("spacesToolbar")?.removeAttribute("wm-has-overflow");
        doc.getElementById("spacesToolbar")?.removeAttribute("wm-dynamic");
        doc.getElementById("wmSpacesMore")?.remove();
        doc.getElementById("wmSpacesMorePopup")?.remove();
      }
    } catch (e) {}
    paneTimer = null;
    removeEmbed();
  }

  getAPI(context) {
    return {
      composeDock: {
        async start() {
          if (started) return;
          started = true;
          Services.prefs.setBoolPref("mailnews.start_page.enabled", true);
          // Startseite muss eine der heise-Seiten sein (sonst heise.de).
          const cur = Services.prefs.getStringPref("mailnews.start_page.url", "");
          if (!SITES.some(s => s.url == cur)) {
            Services.prefs.setStringPref("mailnews.start_page.url", SITES[0].url);
          }
          for (const t of TOPICS) Services.obs.addObserver(globalObserver, t);
          Services.ww.registerNotification(wwObserver);
          try { patchComposeService(); } catch (e) { log("patchComposeService", e); }
          // Lesebereich jedes Mail-Tabs: Startseite, wenn leer (auch für später geöffnete Tabs).
          patchAllPanes();
          paneTimer = Cc["@mozilla.org/timer;1"].createInstance(Ci.nsITimer);
          paneTimer.initWithCallback({ notify: patchAllPanes }, 1000, Ci.nsITimer.TYPE_REPEATING_SLACK);
          barTimer = Cc["@mozilla.org/timer;1"].createInstance(Ci.nsITimer);
          barTimer.initWithCallback({ notify: updateSpacesBar }, 250, Ci.nsITimer.TYPE_REPEATING_SLACK);
          log("gestartet");
        },
      },
    };
  }
};
