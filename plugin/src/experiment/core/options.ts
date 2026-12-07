/**
 * User options (options page). Each is a boolean pref. Options that only
 * change the look are applied by CSS through the attribute wm-off on the
 * document root, which lists the options that are switched off.
 */

import { PREF, getBool, getString, setBool } from "./prefs";

export const OPTIONS = {
  avatars: { pref: "extensions.wm-dock.avatars", default: true },
  senderEmail: { pref: "extensions.wm-dock.senderEmail", default: true },
  groupByDate: { pref: "extensions.wm-dock.groupByDate", default: true },
  listTabs: { pref: "extensions.wm-dock.listTabs", default: true },
  folderSections: { pref: "extensions.wm-dock.folderSections", default: true },
  composeRibbon: { pref: "extensions.wm-dock.composeRibbon", default: true },
  composeInPane: { pref: "extensions.wm-dock.composeInPane", default: true },
  startPage: { pref: "extensions.wm-dock.startPage", default: true },
  linksInPane: { pref: "extensions.wm-dock.linksInPane", default: false },
  animations: { pref: "extensions.wm-dock.animations", default: true },
  windowsUi: { pref: "extensions.wm-dock.windowsUi", default: false },
} as const;

export type OptionName = keyof typeof OPTIONS;

export const isOn = (name: OptionName): boolean => getBool(OPTIONS[name].pref, OPTIONS[name].default);

export function allOptions(): Record<OptionName, boolean> {
  return Object.fromEntries(Object.keys(OPTIONS).map(name => [name, isOn(name as OptionName)])) as Record<OptionName, boolean>;
}

export function setOption(name: string, value: boolean): void {
  if (!(name in OPTIONS)) throw new Error(`Unknown option ${name}`);
  setBool(OPTIONS[name as OptionName].pref, value);
}

/** Writes wm-off="avatars listTabs ..." on the document root (only changes it when needed). */
export function tagOptions(doc: Document | null | undefined): void {
  const root = doc?.documentElement;
  if (!root) return;
  const off = (Object.keys(OPTIONS) as OptionName[]).filter(name => !isOn(name)).join(" ");
  if (root.getAttribute("wm-off") != off) root.setAttribute("wm-off", off);
  // Background picture of the side panes (drawn by the theme)
  const image = getString(PREF.sidebarImage);
  const value = image ? `url("${image}")` : "";
  if (root.style.getPropertyValue("--wm-nav-image") != value) {
    if (value) root.style.setProperty("--wm-nav-image", value);
    else root.style.removeProperty("--wm-nav-image");
    root.toggleAttribute("wm-nav-image", !!value);
  }
}
