/**
 * Thunderbird's real compose window, loaded into the reading pane instead
 * of a separate window.
 */

import { COMPOSE_URL, HTML_NS, currentAbout3, mainWindow, tabmail } from "../core/env";
import { log } from "../core/log";
import { isOn, tagOptions } from "../core/options";
import { addDockStyles } from "../core/styles";
import { showStartIfEmpty, updateSiteBar } from "../reading-pane/start-page";
import { addSplitHandle, removeSplitHandle } from "../reading-pane/split";
import { addDiscardButton } from "./discard";
import { getEmbed, setEmbed } from "./state";
import { addComposeTabs } from "./tabs";
import { updateComposeOverflow } from "./toolbar";

/** about:3pane that can host a draft right now, or null (then a normal window opens). */
export function canEmbed(): ChromeWindow | null {
  if (!isOn("composeInPane")) return null;
  const about3 = currentAbout3();
  if (!about3) return null; // no mail tab active
  const pane = about3.document.getElementById("messagePane");
  // The reading pane must be visible (not account central, not collapsed)
  return pane && pane.getBoundingClientRect().width > 100 ? about3 : null;
}

export function startEmbed(args: unknown[]): boolean {
  const about3 = canEmbed();
  if (!about3) return false;
  const pane = about3.document.getElementById("messagePane");
  const frame = about3.document.createElementNS(HTML_NS, "iframe") as HTMLIFrameElement;
  frame.id = "wmComposeFrame";
  setEmbed({ about3, frame, args, win: null });
  pane.setAttribute("wm-composing", "true");
  pane.removeAttribute("wm-split"); // a new draft starts without split view
  pane.append(frame);
  addSplitHandle(about3, pane);
  frame.addEventListener(
    "load",
    () => {
      const embed = getEmbed();
      if (embed?.frame == frame && frame.contentWindow) onComposeLoaded(frame.contentWindow);
    },
    true
  );
  frame.setAttribute("src", COMPOSE_URL);
  return true;
}

export function removeEmbed(): void {
  const embed = getEmbed();
  if (!embed) return;
  const { about3, frame, pendingArgs } = embed;
  setEmbed(null);
  try {
    const pane = about3.document.getElementById("messagePane");
    frame.remove(); // runs ComposeUnload inside the embedded window
    pane.removeAttribute("wm-composing");
    pane.removeAttribute("wm-split");
    removeSplitHandle(about3);
    // Show the selected message again, otherwise the start page
    if (about3.gDBView?.numSelected > 0) {
      about3.threadTree.dispatchEvent(new about3.CustomEvent("select"));
    } else {
      showStartIfEmpty(about3);
    }
    updateSiteBar(about3);
  } catch (e) {
    log("removeEmbed", e);
  }
  // A new draft was waiting for the old one to be saved
  if (pendingArgs) {
    about3.setTimeout(() => {
      if (!getEmbed()) startEmbed(pendingArgs);
    }, 0);
  }
}

/** Switches to the mail tab with the draft and puts the cursor into it. */
export function focusEmbed(): void {
  const embed = getEmbed();
  if (!embed) return;
  try {
    const main = mainWindow();
    const tm = tabmail();
    const tab = tm.tabInfo.find((x: TabInfo) => x.chromeBrowser?.contentWindow == embed.about3);
    if (tab && tm.currentTabInfo != tab) tm.switchToTab(tab);
    main.focus();
    embed.frame.focus();
    const w = embed.win;
    if (w) {
      // Empty "To" -> focus it, otherwise the message body
      const to = w.document.querySelector(".address-row:not(.hidden) .address-input");
      const hasRecipients = w.document.querySelector(".address-pill");
      if (to && !hasRecipients) to.focus();
      else w.document.getElementById("messageEditor")?.contentWindow?.focus();
    }
  } catch (e) {
    log("focusEmbed", e);
  }
}

function isPlainNew(args: unknown[]): boolean {
  const p: any = args[0];
  if (!(p instanceof Ci.nsIMsgComposeParams)) return false;
  if (p.type != Ci.nsIMsgCompType.New || p.originalMsgURI) return false;
  const f = p.composeFields;
  return !f || (!f.to && !f.cc && !f.bcc && !f.subject && !f.body && !f.attachments?.hasMoreElements?.());
}

/**
 * Handles a compose request. With a draft already embedded:
 * - new message while a new message is open -> jump to the open draft,
 * - otherwise replace it: unchanged immediately, changed via Thunderbird's
 *   own prompt (save -> replace after saving, discard -> now, cancel -> keep).
 */
export function requestEmbed(args: unknown[]): boolean {
  const embed = getEmbed();
  if (!embed) return startEmbed(args);
  const w = embed.win;
  if (!w || (isPlainNew(args) && w.gComposeType == Ci.nsIMsgCompType.New)) {
    focusEmbed();
    return true;
  }
  focusEmbed();
  let canClose = true;
  try {
    if (typeof w.ComposeCanClose == "function") canClose = w.ComposeCanClose();
  } catch (e) {
    log("ComposeCanClose", e);
  }
  if (!canClose) {
    // Being saved and closed afterwards -> open the new draft then
    if (w.gCloseWindowAfterSave) embed.pendingArgs = args;
    return true;
  }
  try {
    w.MsgComposeCloseWindow?.(); // calls removeEmbed via our hook
  } catch (e) {
    log("replace draft", e);
  }
  removeEmbed();
  return startEmbed(args);
}

function onComposeLoaded(win: ChromeWindow): void {
  addDockStyles(win);
  tagOptions(win.document);
  addDiscardButton(win);
  if (isOn("composeRibbon")) addComposeTabs(win);
  updateComposeOverflow(win);
  win.setTimeout(() => updateComposeOverflow(win), 300);
  win.addEventListener("resize", () => updateComposeOverflow(win));
  // Thunderbird closes compose via MsgComposeCloseWindow() / window.close().
  // window.close() does nothing inside an iframe, so redirect both.
  const originalClose = win.MsgComposeCloseWindow;
  win.MsgComposeCloseWindow = function () {
    try {
      originalClose?.call(win);
    } catch (e) {
      log("MsgComposeCloseWindow", e);
    }
    removeEmbed();
  };
  win.close = () => removeEmbed();
  win.document.documentElement.setAttribute("wm-embedded", "true");
}
