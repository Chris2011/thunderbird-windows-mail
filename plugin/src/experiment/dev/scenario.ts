/**
 * Development only (stripped from release builds): puts Thunderbird into a
 * defined state for screenshots, selected via the preference
 * extensions.wm-dock.devScenario = message | compose | split.
 */

import { mainWindow } from "../core/env";
import { log } from "../core/log";
import { getString } from "../core/prefs";

const PREF_SCENARIO = "extensions.wm-dock.devScenario";

const wait = (win: ChromeWindow, ms: number) => new Promise(resolve => win.setTimeout(resolve, ms));

function composeParams(): any {
  const params = Cc["@mozilla.org/messengercompose/composeparams;1"].createInstance(Ci.nsIMsgComposeParams);
  params.type = Ci.nsIMsgCompType.New;
  params.format = Ci.nsIMsgCompFormat.HTML;
  const fields = Cc["@mozilla.org/messengercompose/composefields;1"].createInstance(Ci.nsIMsgCompFields);
  fields.to = "Anna Becker <anna.becker@example.org>";
  fields.subject = "Agenda for Monday";
  fields.body = "<p>Hi Anna,</p><p>thanks, the agenda looks good to me.</p><p>Best regards<br>Max</p>";
  params.composeFields = fields;
  return params;
}

/** Index of the n-th message row, skipping date group headers. */
function messageRow(about3: any, n: number): number {
  for (let i = 0; i < about3.gDBView.rowCount; i++) {
    if (about3.gDBView.getRowProperties(i).includes("dummy")) continue;
    if (n-- == 0) return i;
  }
  return 0;
}

export async function runDevScenario(): Promise<void> {
  const scenario = getString(PREF_SCENARIO);
  if (!scenario) return;
  const main = mainWindow();
  try {
    await wait(main, 8000);
    const { MailServices } = ChromeUtils.importESModule("resource:///modules/MailServices.sys.mjs");
    const inbox = MailServices.accounts.defaultAccount.incomingServer.rootFolder.getFolderWithFlags(Ci.nsMsgFolderFlags.Inbox);
    let about3 = main.document.getElementById("tabmail").currentAbout3Pane;
    for (let i = 0; i < 40 && typeof about3?.displayFolder != "function"; i++) {
      await wait(main, 500);
      about3 = main.document.getElementById("tabmail").currentAbout3Pane;
    }
    about3.displayFolder(inbox.URI);
    await wait(main, 2500);
    if (scenario == "message") {
      about3.threadTree.selectedIndex = messageRow(about3, 0);
    } else if (scenario == "compose" || scenario == "split") {
      MailServices.compose.OpenComposeWindowWithParams(null, composeParams());
      await wait(main, 2500);
      if (scenario == "split") about3.threadTree.selectedIndex = messageRow(about3, 1);
    }
    log("dev scenario done:", scenario);
  } catch (e) {
    log("dev scenario", e);
  }
}
