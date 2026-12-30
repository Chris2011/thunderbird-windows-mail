/**
 * Several selected messages (conversation, date group, multiple selection) in
 * the reading pane: every message looks like a message header in Windows Mail
 * (avatar, sender with address, date, recipients), followed by the full message.
 * A click on the header opens the message alone, the arrow folds it up.
 * Builds on Thunderbird's own summary page (multimessageview.xhtml).
 */

import { t } from "../core/i18n";
import { log } from "../core/log";
import { isOn, tagOptions } from "../core/options";
import { addDockStyles } from "../core/styles";
import { paintAvatar, splitSender } from "../message-list/cards";
import { GroupMessages } from "./group-messages";

const views = new WeakMap<object, GroupMessages>();

/** Label of the selected date group ("Today"), empty for a real conversation. */
function groupLabel(about3: any): string {
  if (!about3.gViewWrapper?.showGroupedBySort || about3.gDBView?.selection?.count != 1) return "";
  return about3.gDBView.cellTextForColumn(about3.threadTree.selectedIndex, "subjectCol");
}

function names(addresses: string): string {
  const { MailServices } = ChromeUtils.importESModule("resource:///modules/MailServices.sys.mjs");
  return MailServices.headerParser
    .parseDecodedHeader(addresses)
    .map((a: any) => a.name || a.email)
    .join("; ");
}

/** Like the message list: the time today, date and time before. */
function dateText(date: Date): string {
  const today = date.toDateString() == new Date().toDateString();
  return new Services.intl.DateTimeFormat(undefined, { dateStyle: today ? undefined : "short", timeStyle: "short" }).format(date);
}

function decorate(win: any, item: any, message: any, conversation: boolean): void {
  const doc = win.document;
  const { name, email } = splitSender(message.mime2DecodedAuthor);
  const add = (className: string, text: string) => {
    const span = doc.createElement("span");
    span.className = className;
    span.textContent = text;
    return span;
  };

  const avatar = add("wm-avatar", "");
  avatar.setAttribute("aria-hidden", "true");
  paintAvatar(avatar, name);
  const author = item.querySelector(".author");
  author.textContent = name;
  const sender = add("wm-group-sender", "");
  sender.append(author);
  if (email && isOn("senderEmail")) sender.append(add("wm-sender-email", `<${email}>`));
  const date = item.querySelector(".date");
  date.textContent = dateText(new Date(message.date / 1000));
  const lines = [sender, date];
  if (!conversation) lines.push(add("subject", message.mime2DecodedSubject || t("noSubject")));
  lines.push(add("wm-group-to", `${t("groupTo")} ${names(message.mime2DecodedRecipients)}`));
  const header = item.querySelector(".item-header");
  header.replaceChildren(...lines, item.querySelector(".tags"));
  item.prepend(avatar);

  // the whole header opens the message, not only the sender's name
  const open = win.gMessageSummary._selectCallback;
  header.tabIndex = 0;
  item.addEventListener("click", (event: any) => {
    if (event.target.closest(".wm-group-toggle")) return;
    event.stopPropagation();
    open([message]);
  }, true);
  header.addEventListener("keydown", (event: any) => {
    if (event.key == "Enter") open([message]);
  });
}

/**
 * Loads the summary page again, as chrome: Thunderbird loads it as content,
 * where the message pages could not reach the main window (top).
 */
function reloadPage(browser: any): void {
  if (!browser.hidden) return;
  browser.removeAttribute("type");
  browser.parentNode.insertBefore(browser, browser.nextSibling); // a moved browser gets a new docshell
}

export function ensureGroupView(about3: ChromeWindow, pane: any): void {
  const browser = pane.multiMessageBrowser;
  if (browser?.getAttribute("type") == "content") return reloadPage(browser);
  const win = browser?.contentWindow;
  const summary = win?.gMessageSummary;
  if (!summary || win.document.readyState != "complete") return;
  // Still patched by the add-on as it was before an update
  if (!views.has(summary) && win.document.documentElement.hasAttribute("wm-group-view")) return reloadPage(browser);
  tagOptions(win.document);
  views.get(summary)?.refit();
  if (views.has(summary)) return;
  const messagesView = new GroupMessages(about3, win);
  views.set(summary, messagesView);
  addDockStyles(win);
  win.document.documentElement.setAttribute("wm-group-view", "true");
  let label = "";
  let conversation = false;

  const { summarize, setHeading, makeSummaryItem, clear } = summary;
  summary.clear = function () {
    messagesView.clear();
    return clear.call(this);
  };
  summary.summarize = function (type: string, messages: any[], ...rest: unknown[]) {
    label = groupLabel(about3);
    // newest message of a conversation first, like Windows Mail
    conversation = type == "thread" && !label;
    const sorted = conversation ? [...messages].sort((a, b) => b.date - a.date) : messages;
    summarize.call(this, "thread", sorted, ...rest); // one entry per message, also for a multiple selection
    messagesView.start();
  };
  summary.setHeading = function (title: string, subtitle: string) {
    if (!label && !conversation) return setHeading.call(this, subtitle, "");
    return setHeading.call(this, label || title, subtitle);
  };
  summary.makeSummaryItem = function (messages: any[], options: any) {
    const item = makeSummaryItem.call(this, messages, options);
    try {
      decorate(win, item, messages[0], conversation);
      messagesView.add(item, messages[0]);
    } catch (e) {
      log("group view", e);
    }
    return item;
  };
}