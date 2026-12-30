/**
 * Development only (stripped from release builds): puts Thunderbird into a
 * defined state for screenshots, selected via the preference
 * extensions.wm-dock.devScenario = message | compose | split.
 */

import { mainWindow } from "../core/env";
import { extensionUrl } from "../core/i18n";
import { log } from "../core/log";
import { setSidebarImage } from "../core/sidebar-image";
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

/** Picture from inside Thunderbird (works without a visible desktop), saved as wm-shot.png in the profile. */
async function snapshot(main: any, name = "wm-shot.png"): Promise<string> {
  const bitmap = await main.browsingContext.currentWindowGlobal.drawSnapshot(null, 1, "white");
  const canvas = main.document.createElementNS("http://www.w3.org/1999/xhtml", "canvas");
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  canvas.getContext("2d").drawImage(bitmap, 0, 0);
  const blob: Blob = await new Promise(resolve => canvas.toBlob(resolve));
  const file = PathUtils.join(PathUtils.profileDir, name);
  await IOUtils.write(file, new Uint8Array(await blob.arrayBuffer()));
  return file;
}

export async function runDevScenario(): Promise<void> {
  const scenario = getString(PREF_SCENARIO);
  if (!scenario) return;
  const main = mainWindow();
  try {
    await wait(main, 8000);
    if (scenario == "image") {
      // Same path as the options page: data URL -> setSidebarImage
      const bytes: Uint8Array = await IOUtils.read(getString("extensions.wm-dock.devImage"));
      const base64 = ChromeUtils.base64URLEncode(bytes, { pad: true }).replace(/-/g, "+").replace(/_/g, "/");
      log("image set", await setSidebarImage(`data:image/png;base64,${base64}`));
      return;
    }
    if (scenario == "fetch") {
      // Fetches from every account and records what Thunderbird does (test servers only)
      const { MailServices } = ChromeUtils.importESModule("resource:///modules/MailServices.sys.mjs");
      const servers = MailServices.accounts.allServers.filter((s: any) => s.type == "imap");
      for (const server of servers) {
        const origin = `imap://${server.hostname}`;
        const login = Cc["@mozilla.org/login-manager/loginInfo;1"].createInstance(Ci.nsILoginInfo);
        login.init(origin, null, origin, server.username, "test", "", "");
        if (getString("extensions.wm-dock.devSeed")) await Services.logins.addLoginAsync(login).catch((e: unknown) => log("seed", e));
      }
      for (let i = 0; i < 12; i++) {
        await wait(main, 12000);
        const windows = [...Services.wm.getEnumerator(null)].map((w: any) => w.location.href.split("/").pop());
        log("fetch", windows.join(" "));
        if (i == 4) log("fetch bar", main.specialTabs.msgNotificationBar.allNotifications.map((n: any) => n.messageText?.textContent ?? n.label).join(" || "), await snapshot(main));
      }
      return;
    }
    if (scenario == "group") {
      // Reading pane with several messages: conversation, long date group, multiple selection (local test mails)
      const { MailServices } = ChromeUtils.importESModule("resource:///modules/MailServices.sys.mjs");
      const about3 = main.document.getElementById("tabmail").currentAbout3Pane;
      const folder = MailServices.accounts.localFoldersServer.rootFolder.getChildNamed("Demo");
      about3.displayFolder(folder.URI);
      await wait(main, 4000);
      const collapse = () => about3.gViewWrapper.dbView.doCommand(Ci.nsMsgViewCommandType.collapseAll);
      const select = (text: string) => {
        for (let i = 0; i < about3.gDBView.rowCount; i++) {
          if (about3.gDBView.cellTextForColumn(i, "subjectCol").includes(text)) return (about3.threadTree.selectedIndex = i);
        }
        return -1;
      };
      const view = () => about3.messagePane.multiMessageBrowser.contentDocument;
      const show = async (name: string) => {
        await wait(main, 3500);
        const items = [...view().querySelectorAll("#messageList > li")];
        const bodies = items.map((li: any) => li.querySelector(".wm-group-body"));
        log("group", name, view().getElementById("heading").textContent.replace(/\s+/g, " "), "entries", items.length,
          "loaded", items.filter((li: any) => li.querySelector("browser")).length, "unread in folder", folder.getNumUnread(false));
        log("  heights", bodies.map((body: any) => body?.offsetHeight).slice(0, 12).join(" "));
        await snapshot(main, `wm-${name}.png`);
      };
      about3.gViewWrapper.showThreaded = true;
      collapse();
      select("Sommerfest");
      await show("thread");
      const toggles = () => [...view().querySelectorAll(".wm-group-toggle")] as any[];
      const states = () => toggles().map(b => b.getAttribute("aria-expanded") + ":" + Math.round(b.parentNode.offsetHeight)).join(" ");
      const before = states();
      toggles()[0].click();
      toggles()[2].click();
      log("fold", before, "->", states(), "still a group", !about3.messagePane.multiMessageBrowser.hidden);
      about3.threadTree.selectedIndex = 1;
      await wait(main, 1000);
      select("Sommerfest");
      await show("folded");
      log("selected again", states());
      toggles()[0].click();
      await wait(main, 2500);
      log("unfolded", states());
      toggles()[1].click();
      toggles()[1].click();
      await wait(main, 1500);
      log("fold and unfold", states());
      about3.threadTree.selectedIndices = [0, 1, 2];
      await show("multi");
      about3.gViewWrapper.showGroupedBySort = true;
      collapse();
      about3.threadTree.selectedIndex = about3.gDBView.rowCount - 1;
      await show("date");
      view().getElementById("content").scrollTo(0, 1e6);
      await show("date-end");
      view().querySelector("#messageList > li:last-child .item-header").click();
      await wait(main, 1500);
      log("group click", about3.gDBView.selection.count, about3.messagePane.messageBrowser.hidden, about3.gDBView.hdrForFirstSelectedMessage?.mime2DecodedSubject,
        "MsgLoaded", about3.messagePane.messageBrowser.contentWindow.msgLoaded, "unread", folder.getNumUnread(false));
      return;
    }
    if (scenario == "accounts") {
      // Account list: click through the accounts and record what the folder pane shows
      const { MailServices } = ChromeUtils.importESModule("resource:///modules/MailServices.sys.mjs");
      for (const server of MailServices.accounts.allServers.filter((s: any) => s.type == "imap")) {
        const origin = `imap://${server.hostname}`;
        const login = Cc["@mozilla.org/login-manager/loginInfo;1"].createInstance(Ci.nsILoginInfo);
        login.init(origin, null, origin, server.username, "test", "", "");
        await Services.logins.addLoginAsync(login).catch((e: unknown) => log("seed", e));
        void server.passwordPromptRequired; // loads the password
        server.performExpand(null);
      }
      await wait(main, 6000);
      const about3 = main.document.getElementById("tabmail").currentAbout3Pane;
      const tree = about3.document.getElementById("folderTree");
      const visible = () =>
        [...tree.querySelectorAll(".container")]
          .filter((c: any) => c.getBoundingClientRect().height > 1 && c.checkVisibility())
          .sort((a: any, b: any) => a.getBoundingClientRect().top - b.getBoundingClientRect().top)
          .map((c: any) => c.querySelector(".name").textContent + (c.parentElement.classList.contains("selected") ? "*" : ""))
          .join(" | ");
      const accounts = tree.querySelectorAll('li[data-mode="all"] > ul > li[data-server-type]');
      log("accounts start", visible());
      for (const i of [1, 0, 1]) {
        accounts[i].querySelector(".name").click();
        await wait(main, 1500);
        log("accounts click", i, visible(), "title", about3.document.title);
        if (i == 0) log(await snapshot(main));
      }
      return;
    }
    const { MailServices } = ChromeUtils.importESModule("resource:///modules/MailServices.sys.mjs");
    const inbox = MailServices.accounts.defaultAccount.incomingServer.rootFolder.getFolderWithFlags(Ci.nsMsgFolderFlags.Inbox);
    let about3 = main.document.getElementById("tabmail").currentAbout3Pane;
    for (let i = 0; i < 40 && typeof about3?.displayFolder != "function"; i++) {
      await wait(main, 500);
      about3 = main.document.getElementById("tabmail").currentAbout3Pane;
    }
    about3.displayFolder(inbox.URI);
    await wait(main, 2500);
    if (scenario == "links") {
      // Start page link through Thunderbird's link actor, as a click would send it
      const pane = about3.document.getElementById("messagePane");
      await wait(main, 4000);
      const actor = pane.webBrowser.browsingContext.currentWindowGlobal.getActor("StrictLinkClickHandler");
      actor.receiveMessage({ name: "openLinkExternally", data: "https://www.heise.de/newsticker/" });
      await wait(main, 5000);
      log("links", pane.webBrowser.currentURI.spec, "canGoBack", pane.webBrowser.canGoBack, "back hidden", about3.document.getElementById("wmSiteBack")?.hidden);
    } else if (scenario == "bubbles") {
      // Large unread counts for the collapsed-rail bubbles (display only)
      const rows = [...about3.document.querySelectorAll("#folderTree li")].filter((r: any) => "unreadCount" in r);
      [39, 150, 1234].forEach((n, i) => rows[i + 2] && ((rows[i + 2] as any).unreadCount = n));
    } else if (scenario == "options") {
      main.document.getElementById("tabmail").openTab("contentTab", { url: extensionUrl("options/options.html") });
    } else if (scenario == "animate") {
      // Measures the animations: folder pane width and mini month style over time
      const pane = about3.document.getElementById("folderPane");
      about3.document.getElementById("wmToggleFolders")?.click();
      for (const ms of [0, 100, 200, 400]) {
        log("animate folderPane", ms, Math.round(pane.getBoundingClientRect().width));
        await wait(main, ms == 0 ? 100 : ms == 100 ? 100 : 200);
      }
      await wait(main, 1500);
      log("animate folderPane later", Math.round(pane.getBoundingClientRect().width), about3.document.body.hasAttribute("wm-sidebar-collapsed"), about3.getComputedStyle(about3.document.body).gridTemplateColumns, about3.getComputedStyle(about3.document.body).transitionProperty);
      const month = main.document.getElementById("calMinimonth");
      month?.querySelector(".months-forward-button")?.click();
      await wait(main, 100);
      const grid = month?.querySelector(".minimonth-cal-box");
      const style = grid && main.getComputedStyle(grid);
      log("animate month", grid?.getAttribute("wm-slide"), style?.animationName, style?.opacity);
    } else if (scenario == "searchstart") {
      // Focus into the empty top search by event: start view
      await wait(main, 4000);
      main.document.querySelector("global-search-bar")?.dispatchEvent(new main.FocusEvent("focusin", { bubbles: true, composed: true }));
      await wait(main, 2500);
      const panel = main.document.getElementById("wmQuickSearch");
      log("search start", panel?.hidden, panel?.textContent?.slice(0, 400));
    } else if (scenario == "searchclear") {
      // Types and then empties the field by input events: start view again
      await wait(main, 4000);
      const input = main.document.querySelector("global-search-bar")?.shadowRoot?.querySelector("input");
      const panel = main.document.getElementById("wmQuickSearch");
      for (const text of ["lukas", ""]) {
        input.value = text;
        input.dispatchEvent(new main.InputEvent("input", { bubbles: true, composed: true }));
        await wait(main, 2500);
        log(`search "${text}"`, panel?.hidden, panel?.textContent?.slice(0, 120));
      }
    } else if (scenario == "searchout") {
      // Opens the start view by real focus, then leaves by focus change and by a click on the toolbar
      await wait(main, 4000);
      const bar = main.document.querySelector("global-search-bar");
      const panel = main.document.getElementById("wmQuickSearch");
      bar.focus();
      await wait(main, 2000);
      log("search out: open", panel?.hidden);
      about3.document.getElementById("threadTree")?.focus();
      await wait(main, 500);
      log("search out: after focus list", panel?.hidden);
      bar.dispatchEvent(new main.FocusEvent("focusin", { bubbles: true, composed: true }));
      await wait(main, 2000);
      log("search out: reopened", panel?.hidden);
      main.document.getElementById("unifiedToolbarContent")?.dispatchEvent(new main.MouseEvent("mousedown", { bubbles: true }));
      await wait(main, 500);
      log("search out: after toolbar click", panel?.hidden);
    } else if (scenario == "qfbtext") {
      // "Filter messages by" in the filter menu, body search on by default
      const doc = about3.document;
      doc.getElementById("threadPaneQuickFilterButton")?.click();
      await wait(main, 1500);
      const input = doc.getElementById("qfb-qs-textbox")?.shadowRoot?.querySelector("input");
      input.value = "budget";
      input.dispatchEvent(new main.InputEvent("input", { bubbles: true, composed: true }));
      await wait(main, 2000);
      const pressed = () => ["sender", "recipients", "subject", "body"].map(n => `${n}=${doc.getElementById(`qfb-qs-${n}`)?.pressed}`).join(" ");
      log("qfbtext", pressed(), "row shown", about3.getComputedStyle(doc.getElementById("quick-filter-bar-filter-text-bar")).display != "none", "count", doc.getElementById("qfb-results-label")?.textContent);
      const popup = doc.getElementById("quickFilterButtonsContext");
      doc.getElementById("qfd-dropdown").click();
      await wait(main, 1000);
      log("qfbtext menu", [...popup.children].map((m: any) => m.localName == "menuseparator" ? "—" : `${m.label}${m.hasAttribute("checked") ? "✓" : ""}${m.disabled ? "(caption)" : ""}`).join(" | "));
      const sender = popup.querySelectorAll(".wm-text-filter[type=checkbox]")[0];
      sender.toggleAttribute("checked"); // a real click flips the check, then fires "command"
      sender.doCommand();
      await wait(main, 1500);
      log("qfbtext after sender off", pressed(), "count", doc.getElementById("qfb-results-label")?.textContent, "stored", Services.xulStore.getValue("chrome://messenger/content/messenger.xhtml", "quickFilter", "textFilters"));
      popup.hidePopup();
    } else if (scenario == "qfbmenu") {
      // Quick filter buttons behind the filter menu: open it, switch on "unread"
      const doc = about3.document;
      doc.getElementById("threadPaneQuickFilterButton")?.click();
      await wait(main, 1500);
      const shown = (el: any) => !!el && about3.getComputedStyle(el).display != "none";
      // wide list, where Thunderbird itself would show the buttons
      doc.getElementById("threadPane").style.minWidth = "700px";
      await wait(main, 500);
      log("qfbmenu buttons shown", shown(doc.querySelector(".quickFilterButtons")), "menu button shown", shown(doc.getElementById("qfd-dropdown")), "list width", Math.round(doc.getElementById("threadPane")?.getBoundingClientRect().width));
      const popup = doc.getElementById("quickFilterButtonsContext");
      doc.getElementById("qfd-dropdown").click();
      await wait(main, 1000);
      log("qfbmenu popup", popup?.state, [...(popup?.querySelectorAll("menuitem") ?? [])].map((m: any) => m.label).join(" | "));
      const item = doc.getElementById("quickFilterButtonsContextUnreadToggle");
      item?.setAttribute("checked", "true"); // a real click checks the item, then fires "command"
      item?.doCommand();
      await wait(main, 1500);
      popup?.hidePopup?.();
      const dd = doc.getElementById("qfd-dropdown");
      dd.getAnimations().forEach((a: any) => a.finish()); // background window: transitions do not advance
      log("qfbmenu unread pressed", doc.getElementById("qfb-unread")?.getAttribute("aria-pressed"), "menu button bg", about3.getComputedStyle(dd).backgroundColor);
      await wait(main, 500);
      log("qfbmenu shot", await snapshot(main));
    } else if (scenario == "qfb") {
      // Quick filter with text: layout of the result count next to the field
      about3.document.getElementById("threadPaneQuickFilterButton")?.click();
      await wait(main, 1500);
      const box = about3.document.getElementById("qfb-qs-textbox");
      const input = box?.shadowRoot?.querySelector("input");
      input.value = "project";
      input.dispatchEvent(new main.InputEvent("input", { bubbles: true, composed: true }));
      await wait(main, 2500);
      const width = (id: string) => Math.round(about3.document.getElementById(id)?.getBoundingClientRect().width ?? -1);
      log("qfb", about3.document.getElementById("qfb-results-label")?.textContent, "box", width("qfb-qs-textbox"), "label", width("qfb-results-label"), "bar", width("quick-filter-bar"));
      log("qfb shot", await snapshot(main));
      input.value = "";
      input.dispatchEvent(new main.InputEvent("input", { bubbles: true, composed: true }));
      await wait(main, 2000);
      const shown = (id: string) => about3.getComputedStyle(about3.document.getElementById(id)).display != "none";
      log("qfb cleared: folder count shown", shown("threadPaneFolderCount"), "result count shown", shown("qfb-results-label"));
    } else if (scenario == "search") {
      // Types into the top search by event (no keystrokes): live preview panel
      await wait(main, 4000);
      const bar = main.document.querySelector("global-search-bar");
      bar?.dispatchEvent(new main.CustomEvent("autocomplete", { detail: "lukas" }));
      await wait(main, 2500);
      const panel = main.document.getElementById("wmQuickSearch");
      log("search panel", panel?.hidden, panel?.textContent?.slice(0, 300));
      // extensions.wm-dock.devPick = how many results down to open with Enter (0 = none)
      const pick = Services.prefs.getIntPref("extensions.wm-dock.devPick", 0);
      if (pick) {
        const key = (k: string) => bar.dispatchEvent(new main.KeyboardEvent("keydown", { key: k, bubbles: true, cancelable: true }));
        for (let i = 1; i < pick; i++) key("ArrowDown");
        key("Enter");
        await wait(main, 3000);
        log("search opened", main.document.getElementById("tabmail").currentTabInfo?.mode?.name, panel?.hidden);
      }
    } else if (scenario == "message" || scenario == "sync") {
      about3.threadTree.selectedIndex = messageRow(about3, 0);
      // Fake activity: the Get Messages spinner follows the status feedback
      if (scenario == "sync") {
        await wait(main, 3000);
        main.MsgStatusFeedback._startMeteors();
        await wait(main, 500);
        const sync = about3.document.getElementById("folderPaneGetMessages");
        const before = sync && about3.getComputedStyle(sync, "::before");
        log("sync busy", sync?.hasAttribute("wm-busy"), sync && about3.getComputedStyle(sync).backgroundImage, before?.content, before?.animationName);
      }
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
