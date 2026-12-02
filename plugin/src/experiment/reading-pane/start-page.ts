/**
 * Start page in the reading pane when no message is selected, with a bar
 * to switch between the sites from the options (default: heise sections).
 * Links open in the default browser (Thunderbird treats the reading pane as
 * a single-page browser) or, with the option, in the pane itself with a
 * back button.
 */

import { HTML_NS } from "../core/env";
import { t } from "../core/i18n";
import { log } from "../core/log";
import { PREF, getBool, getString, setBool, setString } from "../core/prefs";
import { isOn } from "../core/options";
import { isComposingIn } from "../compose/state";

export const DEFAULT_SITES = [
  "https://www.heise.de/",
  "https://www.heise.de/developer/",
  "https://www.heise.de/security/",
  "https://www.heise.de/make/",
];

/** The start page sites from the options (http/https URLs). */
export function sites(): string[] {
  try {
    const list = JSON.parse(getString(PREF.startPageSites, "null"));
    if (Array.isArray(list)) return list.filter(isWebUrl);
  } catch {
    // broken pref: fall back to the defaults
  }
  return DEFAULT_SITES;
}

// The experiment scope has no URL class, so web addresses are parsed by hand
const WEB_URL = /^https?:\/\/(?:[^@/?#\s]*@)?([^:/?#\s]+)(?::\d+)?([^?#\s]*)\S*$/i;

export function isWebUrl(url: unknown): url is string {
  return typeof url == "string" && WEB_URL.test(url);
}

/** Short button label: the last path segment ("Developer") or the host ("heise.de"). */
export function siteLabel(url: string): string {
  const [, hostname = url, pathname = ""] = WEB_URL.exec(url) ?? [];
  const last = pathname.split("/").filter(Boolean).pop();
  if (!last) return hostname.replace(/^www\./, "");
  const words = decodeURIComponent(last).replace(/\.[a-z0-9]+$/i, "").replace(/[-_]+/g, " ");
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** Stores the site list (options page input is checked here). */
export function setSites(list: unknown[]): string[] {
  const clean = [...new Set(list.map(url => String(url).trim()).filter(isWebUrl))];
  setString(PREF.startPageSites, JSON.stringify(clean));
  ensureStartPagePrefs();
  return clean;
}

/** Makes sure the start page is enabled and points to one of the sites. */
export function ensureStartPagePrefs(): void {
  const list = sites();
  if (!isOn("startPage") || !list.length) return;
  setBool(PREF.startPageEnabled, true);
  if (!list.includes(getString(PREF.startPageUrl))) setString(PREF.startPageUrl, list[0]);
}

function paneIsEmpty(pane: any): boolean {
  return pane.webBrowser.hidden && pane.messageBrowser.hidden && pane.multiMessageBrowser.hidden;
}

export function showStartIfEmpty(about3: ChromeWindow): void {
  try {
    const pane = about3.document.getElementById("messagePane");
    if (!pane?.webBrowser || isComposingIn(about3)) return;
    if (paneIsEmpty(pane) && isOn("startPage") && sites().length && getBool(PREF.startPageEnabled, true)) pane.showStartPage();
  } catch (e) {
    log("showStartIfEmpty", e);
  }
}

export function addSiteBar(about3: ChromeWindow, pane: any): void {
  const doc = about3.document;
  const list = sites();
  const old = doc.getElementById("wmSiteBar");
  if (old?.dataset.sites == list.join(" ")) return;
  old?.remove(); // the site list changed in the options
  const bar = doc.createElementNS(HTML_NS, "div");
  bar.id = "wmSiteBar";
  bar.dataset.sites = list.join(" ");
  bar.hidden = true;
  const back = doc.createElementNS(HTML_NS, "button");
  back.id = "wmSiteBack";
  back.className = "wm-site";
  back.textContent = "\u2190"; // left arrow
  back.title = t("back");
  back.addEventListener("click", () => pane.webBrowser.goBack());
  bar.append(back);
  for (const url of list) {
    const button = doc.createElementNS(HTML_NS, "button");
    button.className = "wm-site";
    button.textContent = siteLabel(url);
    button.title = url;
    button.dataset.url = url;
    button.addEventListener("click", () => {
      setString(PREF.startPageUrl, url);
      pane.showStartPage();
      updateSiteBar(about3);
    });
    bar.append(button);
  }
  pane.prepend(bar);
}

export function updateSiteBar(about3: ChromeWindow): void {
  try {
    const doc = about3.document;
    const pane = doc.getElementById("messagePane");
    const bar = doc.getElementById("wmSiteBar");
    if (!pane || !bar) return;
    bar.hidden = pane.webBrowser.hidden || isComposingIn(about3) || !isOn("startPage");
    const current = getString(PREF.startPageUrl);
    for (const button of bar.querySelectorAll("[data-url]")) button.classList.toggle("active", button.dataset.url == current);
    const back = doc.getElementById("wmSiteBack");
    if (back) back.hidden = !isOn("linksInPane") || !pane.webBrowser.canGoBack;
  } catch (e) {
    log("updateSiteBar", e);
  }
}

/** Option switched off: give the start page back to Thunderbird's own setting. */
export function resetStartPagePrefs(): void {
  Services.prefs.clearUserPref(PREF.startPageEnabled);
  Services.prefs.clearUserPref(PREF.startPageUrl);
}

// ---------- Links on the start page: open in the pane instead of the browser ----------

let linkHandler: any = null;
let originalReceive: any = null;

/** Thunderbird sends start page links to the default browser; with the option they stay in the pane. */
export function patchLinkHandler(): void {
  if (originalReceive) return;
  linkHandler = ChromeUtils.importESModule("resource:///actors/LinkClickHandlerParent.sys.mjs").StrictLinkClickHandlerParent;
  originalReceive = linkHandler.prototype.receiveMessage;
  linkHandler.prototype.receiveMessage = function (this: any, message: { name: string; data: any }) {
    try {
      const browser = this.browsingContext?.top?.embedderElement;
      const pane = browser?.ownerDocument?.getElementById("messagePane");
      // Only the start page browser of a mail tab, never links in messages
      if (message.name == "openLinkExternally" && isOn("linksInPane") && pane?.webBrowser == browser && isWebUrl(message.data)) {
        pane.displayWebPage(message.data); // the back button follows with the next pane update
        return undefined;
      }
    } catch (e) {
      log("link in pane", e);
    }
    return originalReceive.call(this, message);
  };
}

export function unpatchLinkHandler(): void {
  if (originalReceive) linkHandler.prototype.receiveMessage = originalReceive;
  originalReceive = linkHandler = null;
}
