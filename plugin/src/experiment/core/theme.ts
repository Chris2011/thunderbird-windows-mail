/**
 * The bundled Windows Mail theme (plugin/theme/*.css), registered as global
 * user sheets - the same level as userChrome.css / userContent.css.
 * It is skipped when the same theme is already installed as userChrome.css,
 * so nothing loads twice.
 */

import chromeCss from "../../../theme/userChrome.css";
import contentCss from "../../../theme/userContent.css";
import { log } from "./log";
import { PREF, getBool, setBool } from "./prefs";

export type ThemeState = "addon" | "userChrome" | "off";

// userChrome.css applies to chrome documents only; a global sheet needs the same scope.
const CHROME_SCOPE = '@-moz-document url-prefix("chrome://"), url-prefix("about:3pane"), url-prefix("about:message") {\n';
const SHEETS = [CHROME_SCOPE + chromeCss + "\n}", contentCss].map(css =>
  Services.io.newURI("data:text/css;charset=utf-8," + encodeURIComponent(css)),
);
const MARKER = "Windows Mail Look";

// Thunderbird prefs the theme is designed for (larger font, cards view, vertical layout).
// Set on the default branch only, so the user's own choices always win.
const LOOK_DEFAULTS: Record<string, number> = {
  "mail.uifontsize": 16,
  "mail.uidensity": 2,
  "mail.pane_config.dynamic": 2,
  "mail.threadpane.listview": 0,
  "mail.threadpane.cardsview.rowcount": 2,
  "mailnews.default_view_flags": 96, // grouped by date and expanded, like Windows Mail (folders without own view settings)
};
let savedDefaults: Record<string, number> | null = null;

const sheetService = () => Cc["@mozilla.org/content/style-sheet-service;1"].getService(Ci.nsIStyleSheetService);

/** True if this theme is already active through the profile's userChrome.css. */
function installedAsUserChrome(): boolean {
  try {
    if (!getBool("toolkit.legacyUserProfileCustomizations.stylesheets")) return false;
    const file = Services.dirsvc.get("UChrm", Ci.nsIFile);
    file.append("userChrome.css");
    if (!file.exists()) return false;
    const stream = Cc["@mozilla.org/network/file-input-stream;1"].createInstance(Ci.nsIFileInputStream);
    stream.init(file, 0x01, 0, 0);
    const reader = Cc["@mozilla.org/scriptableinputstream;1"].createInstance(Ci.nsIScriptableInputStream);
    reader.init(stream);
    const head = reader.read(512);
    reader.close();
    return head.includes(MARKER);
  } catch (e) {
    log("installedAsUserChrome", e);
    return false;
  }
}

function setSheets(on: boolean): void {
  const sss = sheetService();
  for (const uri of SHEETS) {
    const registered = sss.sheetRegistered(uri, sss.USER_SHEET);
    if (on && !registered) sss.loadAndRegisterSheet(uri, sss.USER_SHEET);
    if (!on && registered) sss.unregisterSheet(uri, sss.USER_SHEET);
  }
}

function setLookDefaults(on: boolean): void {
  const branch = Services.prefs.getDefaultBranch("");
  if (on && !savedDefaults) {
    savedDefaults = {};
    for (const [name, value] of Object.entries(LOOK_DEFAULTS)) {
      savedDefaults[name] = branch.getIntPref(name, 0);
      branch.setIntPref(name, value);
    }
  } else if (!on && savedDefaults) {
    for (const [name, value] of Object.entries(savedDefaults)) branch.setIntPref(name, value);
    savedDefaults = null;
  }
}

export function themeState(): ThemeState {
  if (!getBool(PREF.themeEnabled, true)) return "off";
  return installedAsUserChrome() ? "userChrome" : "addon";
}

/** Applies the theme according to the option; returns the resulting state. */
export function applyTheme(): ThemeState {
  const state = themeState();
  setSheets(state == "addon");
  setLookDefaults(state != "off");
  log("theme:", state);
  return state;
}

export function setThemeEnabled(enabled: boolean): ThemeState {
  setBool(PREF.themeEnabled, enabled);
  return applyTheme();
}

export function removeTheme(): void {
  setSheets(false);
  setLookDefaults(false);
}
