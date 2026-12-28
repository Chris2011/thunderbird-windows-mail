/**
 * Windows Mail Dock - experiment API "composeDock".
 *
 * Entry point of the privileged part of the add-on. Thunderbird loads this
 * file (bundled into implementation.js) and expects the API class on the
 * global object.
 */

import { preferMonthView } from "./calendar/default-view";
import { installMonthSlide } from "./calendar/month-slide";
import { ensureWindowsCalendarHeader } from "./calendar/windows-header";
import { setSidebarImage, sidebarImageUrl } from "./core/sidebar-image";
import { hideUnifinderOnce } from "./calendar/unifinder";
import { removeEmbed } from "./compose/embed";
import { startIntercept, stopIntercept } from "./compose/intercept";
import { patchComposeService, unpatchComposeService } from "./compose/service";
import { allTabs, createTimer, currentAbout3, isMailTab, mainWindow } from "./core/env";
import { allOptions, setOption } from "./core/options";
import { startFetchErrors, stopFetchErrors } from "./fetch/errors";
import { refreshCards } from "./message-list/cards";
import { updateSyncState } from "./message-list/tabs";
import { ensureQuickSearch, removeQuickSearch } from "./search/quick-search";
import { initI18n } from "./core/i18n";
import { applyTheme, removeTheme, setThemeEnabled, themeState } from "./core/theme";
import { guarded, log } from "./core/log";
import { runDevScenario } from "./dev/scenario";
import { updateHeaderOverflow } from "./message-header/overflow";
import { patchAllPanes } from "./reading-pane/pane";
import { ensureStartPagePrefs, patchLinkHandler, resetStartPagePrefs, setSites, showStartIfEmpty, sites, unpatchLinkHandler } from "./reading-pane/start-page";
import { syncSidebarWidth } from "./sidebar/width";
import { cleanupSpacesBar, updateSpacesBar } from "./spaces/bar";

const { ExtensionCommon } = ChromeUtils.importESModule("resource://gre/modules/ExtensionCommon.sys.mjs");

let started = false;
let paneTimer: any = null;
let layoutTimer: any = null;

/** Fast loop: layout that depends on sizes (widths, overflow menus). */
function layoutTick(): void {
  guarded("syncSidebarWidth", syncSidebarWidth);
  guarded("updateHeaderOverflow", () => updateHeaderOverflow(currentAbout3()));
  guarded("updateSyncState", () => updateSyncState(currentAbout3()));
  guarded("ensureQuickSearch", ensureQuickSearch);
  guarded("updateSpacesBar", updateSpacesBar);
  guarded("installMonthSlide", () => installMonthSlide(mainWindow()));
  guarded("ensureWindowsCalendarHeader", ensureWindowsCalendarHeader);
  if (themeState() != "off") guarded("preferMonthView", preferMonthView);
  if (themeState() != "off") guarded("hideUnifinderOnce", hideUnifinderOnce);
}

function start(): void {
  if (started) return;
  started = true;
  guarded("applyTheme", applyTheme);
  ensureStartPagePrefs();
  startIntercept();
  guarded("patchLinkHandler", patchLinkHandler);
  guarded("patchComposeService", patchComposeService);
  guarded("startFetchErrors", startFetchErrors);
  patchAllPanes();
  paneTimer = createTimer(() => guarded("patchAllPanes", patchAllPanes), 1000);
  layoutTimer = createTimer(layoutTick, 250);
  if (__DEV__) runDevScenario();
  log("started");
}

function stop(): void {
  if (!started) return;
  started = false;
  stopIntercept();
  guarded("unpatchLinkHandler", unpatchLinkHandler);
  guarded("unpatchComposeService", unpatchComposeService);
  guarded("stopFetchErrors", stopFetchErrors);
  paneTimer?.cancel();
  layoutTimer?.cancel();
  paneTimer = layoutTimer = null;
  cleanupSpacesBar();
  guarded("removeQuickSearch", removeQuickSearch);
  removeEmbed();
  guarded("removeTheme", removeTheme);
}

/** Applies a changed option right away where CSS alone is not enough. */
function changeOption(name: string, value: boolean): void {
  setOption(name, value);
  if (name == "startPage") (value ? ensureStartPagePrefs : resetStartPagePrefs)();
  for (const tab of allTabs()) {
    const about3 = isMailTab(tab) ? tab.chromeBrowser?.contentWindow : null;
    if (!about3) continue;
    if (name == "senderEmail") refreshCards(about3);
    if (name == "startPage") {
      const pane = about3.document.getElementById("messagePane");
      if (!value && pane && !pane.webBrowser?.hidden) pane.clearWebPage?.();
      showStartIfEmpty(about3);
    }
  }
  patchAllPanes();
}

(globalThis as any).composeDock = class extends ExtensionCommon.ExtensionAPI {
  onShutdown(isAppShutdown: boolean) {
    if (!isAppShutdown) stop();
  }

  getAPI(context: any) {
    initI18n(context.extension);
    return {
      composeDock: {
        async start() {
          start();
        },
        async getThemeState() {
          return themeState();
        },
        async setThemeEnabled(enabled: boolean) {
          return setThemeEnabled(enabled);
        },
        async getSidebarImage() {
          return sidebarImageUrl();
        },
        async setSidebarImage(dataUrl: string | null) {
          const url = await setSidebarImage(dataUrl);
          patchAllPanes();
          return url;
        },
        async getSites() {
          return sites();
        },
        async setSites(list: string[]) {
          const result = setSites(list);
          patchAllPanes();
          return result;
        },
        async getOptions() {
          return allOptions();
        },
        async setOption(name: string, value: boolean) {
          changeOption(name, value);
          return allOptions();
        },
      },
    };
  }
};
