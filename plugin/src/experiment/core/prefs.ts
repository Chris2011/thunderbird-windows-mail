/**
 * Preference keys and typed accessors. All add-on state lives in
 * extensions.wm-dock.* so it survives restarts.
 */

export const PREF = {
  sidebarCollapsed: "extensions.wm-dock.foldersCollapsed",
  threadsCollapsed: "extensions.wm-dock.threadsCollapsed",
  sidebarWidth: "extensions.wm-dock.sidebarWidth",
  sidebarImage: "extensions.wm-dock.sidebarImage",
  startPageSites: "extensions.wm-dock.startPageSites",
  splitRatio: "extensions.wm-dock.splitRatio",
  themeEnabled: "extensions.wm-dock.theme",
  unifinderHidden: "extensions.wm-dock.unifinderHidden",
  bodySearchOn: "extensions.wm-dock.bodySearchOn",
  startPageEnabled: "mailnews.start_page.enabled",
  startPageUrl: "mailnews.start_page.url",
} as const;

export const getBool = (name: string, fallback = false): boolean => Services.prefs.getBoolPref(name, fallback);
export const setBool = (name: string, value: boolean): void => Services.prefs.setBoolPref(name, value);
export const getInt = (name: string, fallback = 0): number => Services.prefs.getIntPref(name, fallback);
export const setInt = (name: string, value: number): void => Services.prefs.setIntPref(name, value);
export const getString = (name: string, fallback = ""): string => Services.prefs.getStringPref(name, fallback);
export const setString = (name: string, value: string): void => Services.prefs.setStringPref(name, value);
