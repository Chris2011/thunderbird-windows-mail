/**
 * Accounts as a list on top of the folder pane, like Windows Mail: below it
 * only the folders of the chosen account. Uses Thunderbird's own rows (the
 * layout is CSS): the chosen account is expanded, the others are collapsed.
 */

import { isOn } from "../core/options";

const ACCOUNT = '#folderTree > li[data-mode="all"] > ul > li[data-server-type]';
/** Folder tree -> accounts and folder counts it was last synced with. */
const known = new WeakMap<object, string>();

function showChosenAccount(tree: any): void {
  if (!isOn("folderSections")) return;
  const rows: any[] = [...tree.querySelectorAll(ACCOUNT)];
  const chosen = tree.selectedRow?.closest(ACCOUNT) ?? rows.find(row => !row.classList.contains("collapsed")) ?? rows[0];
  for (const row of rows) row == chosen ? tree.expandRow(row) : tree.collapseRow(row);
}

/** A click on an account opens its inbox instead of the account page. */
function openInbox(about3: ChromeWindow, event: any): void {
  if (!isOn("folderSections") || event.button != 0 || event.ctrlKey || event.shiftKey || event.metaKey) return;
  const row = event.target.closest(".container")?.parentElement;
  if (!row?.matches(ACCOUNT) || event.target.closest(".status-icon")) return;
  const { MailServices } = ChromeUtils.importESModule("resource:///modules/MailServices.sys.mjs");
  const inbox = MailServices.folderLookup.getFolderForURL(row.uri)?.getFolderWithFlags(Ci.nsMsgFolderFlags.Inbox);
  if (!inbox) return;
  event.stopPropagation();
  about3.displayFolder(inbox.URI);
}

/** Runs periodically; only acts on a new pane or when accounts or folders were added or removed. */
export function syncAccounts(about3: ChromeWindow): void {
  const tree = about3.document.getElementById("folderTree");
  if (typeof tree?.expandRow != "function") return;
  if (!known.has(tree)) {
    tree.addEventListener("select", () => showChosenAccount(tree));
    tree.addEventListener("click", (event: any) => openInbox(about3, event), true);
  }
  // Thunderbird expands an account whenever a folder is added to it
  const rows = [...tree.querySelectorAll(ACCOUNT)].map((row: any) => `${row.uri} ${row.querySelectorAll("li").length}`);
  const accounts = [isOn("folderSections"), ...rows].join(" ");
  if (known.get(tree) == accounts) return;
  known.set(tree, accounts);
  showChosenAccount(tree);
}
