/**
 * Several selected messages (conversation, date group, multiple selection) in
 * the reading pane: every message looks like a message header in Windows Mail
 * (avatar, sender with address, date, recipients) and opens on click.
 * Builds on Thunderbird's own summary page (multimessageview.xhtml).
 */

import { t } from "../core/i18n";
import { log } from "../core/log";
import { isOn, tagOptions } from "../core/options";
import { addDockStyles } from "../core/styles";
import { paintAvatar, splitSender } from "../message-list/cards";

const patched = new WeakSet<object>();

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

function decorate(win: any, item: any, messages: any[], conversation: boolean): void {
  const doc = win.document;
  const message = messages[0];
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
  const date = item.querySelector(".date") ?? add("date", "");
  date.textContent = dateText(new Date(message.date / 1000));
  const lines = [sender, date];
  if (conversation) {
    lines.push(add("wm-group-to", `${t("groupTo")} ${names(message.mime2DecodedRecipients)}`));
  } else {
    const subject = item.querySelector(".subject") ?? add("subject", message.mime2DecodedSubject || t("noSubject"));
    subject.append(item.querySelector(".count") ?? "");
    lines.push(subject);
  }
  item.querySelector(".item-header").replaceChildren(...lines, item.querySelector(".tags"));
  item.prepend(avatar);

  // the whole message opens it, not only the sender's name
  const open = win.gMessageSummary._selectCallback;
  item.tabIndex = 0;
  item.setAttribute("role", "button");
  item.addEventListener("click", (event: any) => {
    event.stopPropagation();
    open(messages);
  }, true);
  item.addEventListener("keydown", (event: any) => {
    if (event.key == "Enter") open(messages);
  });
}

export function ensureGroupView(about3: ChromeWindow, pane: any): void {
  const win = pane.multiMessageBrowser?.contentWindow;
  const summary = win?.gMessageSummary;
  if (!summary || win.document.readyState != "complete") return;
  tagOptions(win.document);
  if (patched.has(summary)) return;
  patched.add(summary);
  addDockStyles(win);
  win.document.documentElement.setAttribute("wm-group-view", "true");
  let label = "";

  const { summarize, setHeading, makeSummaryItem } = summary;
  summary.summarize = function (type: string, messages: any[], ...rest: unknown[]) {
    label = groupLabel(about3);
    // newest message of a conversation first, like Windows Mail
    const sorted = type == "thread" && !label ? [...messages].sort((a, b) => b.date - a.date) : messages;
    return summarize.call(this, type, sorted, ...rest);
  };
  summary.setHeading = function (title: string, subtitle: string) {
    return setHeading.call(this, label || title, subtitle);
  };
  summary.makeSummaryItem = function (messages: any[], options: any) {
    const item = makeSummaryItem.call(this, messages, options);
    try {
      decorate(win, item, messages, !!options?.belongsToThread && !label);
    } catch (e) {
      log("group view", e);
    }
    return item;
  };
}