/**
 * "Discard" like in Windows Mail: closes the draft without saving.
 * Asks first if something was written. An existing draft that is being
 * edited is kept; only a draft auto-saved during this session is removed.
 */

import { t } from "../core/i18n";
import { log } from "../core/log";

function discard(win: ChromeWindow): void {
  try {
    const changed = win.gContentChanged || win.gMsgCompose?.bodyModified;
    if (changed) {
      const ps = Services.prompt;
      const flags = ps.BUTTON_POS_0 * ps.BUTTON_TITLE_IS_STRING + ps.BUTTON_POS_1 * ps.BUTTON_TITLE_CANCEL + ps.BUTTON_POS_1_DEFAULT;
      const choice = ps.confirmEx(win, t("discardConfirmTitle"), t("discardConfirmText"), flags, t("discard"), null, null, null, {});
      if (choice != 0) return;
    }
    const editingDraft =
      win.gComposeType == Ci.nsIMsgCompType.Draft || win.gComposeType == Ci.nsIMsgCompType.Template;
    if (!editingDraft && win.gMsgCompose?.compFields.draftId) win.RemoveDraft();
    win.SetContentAndBodyAsUnmodified();
  } catch (e) {
    log("discard", e);
  }
  win.MsgComposeCloseWindow();
}

export function addDiscardButton(win: ChromeWindow): void {
  const doc = win.document;
  const bar = doc.getElementById("composeToolbar2");
  if (!bar || doc.getElementById("wmDiscard")) return;
  const button = doc.createXULElement("toolbarbutton");
  button.id = "wmDiscard";
  button.className = "toolbarbutton-1";
  button.setAttribute("label", t("discard"));
  button.setAttribute("tooltiptext", t("discardTooltip"));
  button.addEventListener("command", () => discard(win));
  bar.appendChild(button);
}
