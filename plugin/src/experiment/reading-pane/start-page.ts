/**
 * Start page in the reading pane when no message is selected, with a bar
 * to switch between heise sections. Links on these pages open in the
 * default browser (Thunderbird treats the reading pane as a single-page
 * browser).
 */

import { HTML_NS } from "../core/env";
import { log } from "../core/log";
import { PREF, getBool, getString, setBool, setString } from "../core/prefs";
import { isOn } from "../core/options";
import { isComposingIn } from "../compose/state";

export const SITES = [
  { label: "heise online", url: "https://www.heise.de/" },
  { label: "Developer", url: "https://www.heise.de/developer/" },
  { label: "Security", url: "https://www.heise.de/security/" },
  { label: "Make", url: "https://www.heise.de/make/" },
] as const;

/** Makes sure the start page is enabled and points to one of the sites. */
export function ensureStartPagePrefs(): void {
  if (!isOn("startPage")) return;
  setBool(PREF.startPageEnabled, true);
  const current = getString(PREF.startPageUrl);
  if (!SITES.some(site => site.url == current)) setString(PREF.startPageUrl, SITES[0].url);
}

function paneIsEmpty(pane: any): boolean {
  return pane.webBrowser.hidden && pane.messageBrowser.hidden && pane.multiMessageBrowser.hidden;
}

export function showStartIfEmpty(about3: ChromeWindow): void {
  try {
    const pane = about3.document.getElementById("messagePane");
    if (!pane?.webBrowser || isComposingIn(about3)) return;
    if (paneIsEmpty(pane) && isOn("startPage") && getBool(PREF.startPageEnabled, true)) pane.showStartPage();
  } catch (e) {
    log("showStartIfEmpty", e);
  }
}

export function addSiteBar(about3: ChromeWindow, pane: any): void {
  const doc = about3.document;
  if (doc.getElementById("wmSiteBar")) return;
  const bar = doc.createElementNS(HTML_NS, "div");
  bar.id = "wmSiteBar";
  bar.hidden = true;
  for (const site of SITES) {
    const button = doc.createElementNS(HTML_NS, "button");
    button.className = "wm-site";
    button.textContent = site.label;
    button.dataset.url = site.url;
    button.addEventListener("click", () => {
      setString(PREF.startPageUrl, site.url);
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
    for (const button of bar.children) button.classList.toggle("active", button.dataset.url == current);
  } catch (e) {
    log("updateSiteBar", e);
  }
}

/** Option switched off: give the start page back to Thunderbird's own setting. */
export function resetStartPagePrefs(): void {
  Services.prefs.clearUserPref(PREF.startPageEnabled);
  Services.prefs.clearUserPref(PREF.startPageUrl);
}
