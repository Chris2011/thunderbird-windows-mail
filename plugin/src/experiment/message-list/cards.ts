/**
 * Message list cards: a round avatar with the sender's initials, like
 * Windows Mail. The avatar is only shown by the theme (dock.css hides it).
 */

import { log } from "../core/log";
import { isOn } from "../core/options";

const COLORS = ["#0078D4", "#8764B8", "#038387", "#CA5010", "#498205", "#C239B3", "#4F6BED", "#986F0B"];

export function initials(sender: string): string {
  const name = sender.replace(/<[^>]*>|["']/g, "").trim();
  const parts = name.split(/[\s._@-]+/).filter(Boolean);
  if (!parts.length) return "?";
  const first = parts[0][0];
  const last = parts.length > 1 ? parts[parts.length - 1][0] : "";
  return (first + last).toUpperCase();
}

function colorFor(sender: string): string {
  let hash = 0;
  for (const ch of sender) hash = (hash * 31 + ch.charCodeAt(0)) | 0;
  return COLORS[Math.abs(hash) % COLORS.length];
}

export function paintAvatar(avatar: any, name: string): void {
  avatar.textContent = initials(name);
  avatar.style.backgroundColor = colorFor(name);
}

function decorate(card: any): void {
  const column = card.querySelector(".thread-card-column");
  if (!column) return;
  let avatar = column.querySelector(".wm-avatar");
  if (!avatar) {
    avatar = card.ownerDocument.createElement("span");
    avatar.className = "wm-avatar";
    avatar.setAttribute("aria-hidden", "true");
    column.prepend(avatar);
  }
  const { name, email } = splitSender(card.senderLine?.textContent ?? "");
  paintAvatar(avatar, name);
  showSender(card, name, email);
}

/** "Name <a@b.c>" -> name + address; a bare address stays the name. */
export function splitSender(text: string): { name: string; email: string } {
  const match = text.match(/^\s*"?(.*?)"?\s*<([^>]+)>\s*$/);
  if (match && match[1]) return { name: match[1], email: match[2] };
  return { name: text.trim(), email: match?.[2] ?? "" };
}

/** Name only (like Windows Mail); the address follows when the option is on. */
function showSender(card: any, name: string, email: string): void {
  const line = card.senderLine;
  if (!line || !name) return;
  if (!email && !name.includes("@")) {
    const author: string = card.view?.getMsgHdrAt?.(card._index)?.mime2DecodedAuthor ?? "";
    email = splitSender(author).email;
  }
  line.textContent = name;
  line.title = email ? `${name} <${email}>` : name;
  if (!email || !isOn("senderEmail")) return;
  const span = card.ownerDocument.createElement("span");
  span.className = "wm-sender-email";
  span.textContent = email;
  line.append(" ", span);
}

/** Re-renders the message lists, e.g. after an option changed. */
export function refreshCards(about3: ChromeWindow | null | undefined): void {
  about3?.threadTree?.invalidate?.();
}

/** Wraps thread-card.fillRow once per about:3pane window. */
export function patchCards(about3: ChromeWindow): void {
  const Card = about3.customElements.get("thread-card");
  if (!Card || Card.prototype.wmFillRow) return;
  const fillRow = Card.prototype.fillRow;
  Card.prototype.wmFillRow = fillRow;
  Card.prototype.fillRow = function (this: any, ...args: unknown[]) {
    const result = fillRow.apply(this, args);
    try {
      decorate(this);
    } catch (e) {
      log("card avatar", e);
    }
    return result;
  };
  about3.threadTree?.invalidate?.();
}
