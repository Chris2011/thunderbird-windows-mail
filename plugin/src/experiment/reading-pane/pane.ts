/**
 * Hooks into the reading pane (<message-pane>) of every mail tab: start
 * page, split view, toggles, close button.
 */

import { allTabs, isMailTab } from "../core/env";
import { addDockStyles } from "../core/styles";
import { t } from "../core/i18n";
import { patchCards } from "../message-list/cards";
import { tagOptions } from "../core/options";
import { getEmbed } from "../compose/state";
import { ensureFilterMenu, ensureListTabs, moveFilterCount, moveGetMessages } from "../message-list/tabs";
import { groupByDateOnce } from "../message-list/groups";
import { isComposingIn } from "../compose/state";
import { syncAccounts } from "../sidebar/accounts";
import { addMailToggles, applyAllSidebars, applyMailState } from "../sidebar/collapse";
import { ensureMessageCloseButton } from "./close-button";
import { ensureGroupView } from "./group-view";
import { updateSplitState } from "./split";
import { addSiteBar, showStartIfEmpty, updateSiteBar } from "./start-page";

const PANE_METHODS = ["displayMessage", "displayMessages", "clearAll", "displayWebPage", "clearWebPage"];
const patched = new WeakSet<object>();

function patchPane(about3: ChromeWindow): void {
  const pane = about3.document.getElementById("messagePane");
  if (!pane || patched.has(pane) || typeof pane.displayMessage != "function") return;
  patched.add(pane);
  // Tells the theme that the add-on manages the bottom bar width
  const root = about3.document.documentElement;
  root.setAttribute("wm-dynamic-bar", "true");
  // Section labels of the folder pane ("Accounts", "Folders"), drawn by the theme
  root.style.setProperty("--wm-label-accounts", JSON.stringify(t("sectionAccounts")));
  root.style.setProperty("--wm-label-folders", JSON.stringify(t("sectionFolders")));
  addDockStyles(about3);
  patchCards(about3);
  addSiteBar(about3, pane);
  addMailToggles(about3);
  for (const name of PANE_METHODS) {
    const original = pane[name];
    pane[name] = function (...args: unknown[]) {
      const result = original.apply(this, args);
      if (isComposingIn(about3)) updateSplitState(pane, name);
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

/** Runs periodically: patches new mail tabs and keeps all panes in sync. */
export function patchAllPanes(): void {
  applyAllSidebars();
  tagOptions(getEmbed()?.win?.document);
  for (const tab of allTabs()) {
    const about3 = tab.chromeBrowser?.contentWindow;
    if (isMailTab(tab) && about3?.document.readyState == "complete") {
      patchPane(about3);
      applyMailState(about3);
      tagOptions(about3.document);
      ensureListTabs(about3);
      syncAccounts(about3);
      moveGetMessages(about3);
      moveFilterCount(about3);
      ensureFilterMenu(about3);
      groupByDateOnce(about3);
      const pane = about3.document.getElementById("messagePane");
      if (pane) {
        ensureMessageCloseButton(about3, pane);
        ensureGroupView(about3, pane);
        addSiteBar(about3, pane); // rebuilds the bar when the site list changed
        updateSiteBar(about3); // back button state after navigating
      }
    }
  }
}
