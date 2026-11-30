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
  const sender = card.senderLine?.textContent ?? "";
  avatar.textContent = initials(sender);
  avatar.style.backgroundColor = colorFor(sender);
  if (isOn("senderEmail")) addSenderEmail(card, sender);
}

/** Optional: the sender's address after the name (fillRow resets the line each time). */
function addSenderEmail(card: any, sender: string): void {
  if (!card.senderLine || sender.includes("@")) return;
  const author: string = card.view?.getMsgHdrAt?.(card._index)?.mime2DecodedAuthor ?? "";
  const email = author.match(/<([^>]+)>/)?.[1] ?? (author.includes("@") ? author.trim() : "");
  if (!email) return;
  const span = card.ownerDocument.createElement("span");
  span.className = "wm-sender-email";
  span.textContent = email;
  card.senderLine.append(" ", span);
  card.senderLine.title = `${sender} <${email}>`;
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
