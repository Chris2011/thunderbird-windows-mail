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
#messagePane[wm-composing] > :not(#wmComposeFrame) { display: none !important; }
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
#wmDiscard { margin-inline-start: 8px; }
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
  addDockStyles(about3);
  addSiteBar(about3, pane);
  for (const name of ["displayMessage", "displayMessages", "clearAll", "displayWebPage", "clearWebPage"]) {
    const orig = pane[name];
    pane[name] = function (...args) {
      const result = orig.apply(this, args);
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
  for (const tab of tabmail.tabInfo) {
    const w = tab.chromeBrowser && tab.chromeBrowser.contentWindow;
    if (tab.mode && tab.mode.name == "mail3PaneTab" && w && w.document.readyState == "complete") {
      patchPane(w);
      const pane = w.document.getElementById("messagePane");
      if (pane) ensureMessageCloseButton(w, pane);
    }
  }
}

// ---------- Verfassen im Lesebereich ----------
function removeEmbed() {
  if (!embed) return;
  const { about3, frame } = embed;
  embed = null;
  try {
    const pane = about3.document.getElementById("messagePane");
    frame.remove(); // löst ComposeUnload im eingebetteten Fenster aus
    pane.removeAttribute("wm-composing");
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

// Neues Verfassen-Fenster abfangen, bevor es angezeigt wird. true = übernommen.
function tryIntercept(win) {
  try {
    if (win.__wmChecked) return false;
    let url = "";
    try { url = win.document.documentURI; } catch (e) {}
    const isCompose = url == COMPOSE_URL ||
      (win.arguments && win.arguments[0] instanceof Ci.nsIMsgComposeParams);
    if (!isCompose || !win.arguments) return false;
    win.__wmChecked = true;
    // Parameter so übernehmen, wie Thunderbird sie dem Fenster gibt
    // (nsIMsgComposeParams aus der Oberfläche, oder Text + Kommandozeile).
    const args = Array.from(win.arguments);
    log("Verfassen-Fenster erkannt, args:", args.length);
    if (embed) return false; // schon ein Entwurf im Lesebereich -> normales Fenster
    const about3 = currentAbout3();
    if (!about3) return false; // kein Mail-Tab offen -> normales Fenster
    const pane = about3.document.getElementById("messagePane");
    if (!pane) return false;

    try { win.stop(); } catch (e) {}
    win.close();

    const frame = about3.document.createElementNS(HTML_NS, "iframe");
    frame.id = "wmComposeFrame";
    embed = { about3, frame, args, win: null };
    pane.setAttribute("wm-composing", "true");
    pane.append(frame);
    frame.addEventListener("load", () => {
      if (embed && embed.frame == frame && frame.contentWindow) onComposeLoaded(frame.contentWindow);
    }, true);
    frame.setAttribute("src", COMPOSE_URL);
    log("Verfassen abgefangen");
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
    if (paneTimer) paneTimer.cancel();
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
          // Lesebereich jedes Mail-Tabs: Startseite, wenn leer (auch für später geöffnete Tabs).
          patchAllPanes();
          paneTimer = Cc["@mozilla.org/timer;1"].createInstance(Ci.nsITimer);
          paneTimer.initWithCallback({ notify: patchAllPanes }, 1000, Ci.nsITimer.TYPE_REPEATING_SLACK);
          log("gestartet");
        },
      },
    };
  }
};
