/**
 * "All | Unread" tabs above the message list, in the place of Windows Mail's
 * "Focused | Other" (Thunderbird has no focused inbox). They switch
 * Thunderbird's own "unread only" view. Only shown by the theme.
 */

import { t } from "../core/i18n";

function update(about3: ChromeWindow, bar: Element): void {
  const unread = !!about3.gViewWrapper?.showUnreadOnly;
  for (const button of bar.querySelectorAll("button")) {
    button.setAttribute("aria-selected", String((button.dataset.unread == "true") == unread));
  }
}

export function ensureListTabs(about3: ChromeWindow): void {
  const doc = about3.document;
  const header = doc.getElementById("threadPaneHeaderBar");
  if (!header) return;
  let bar = doc.getElementById("wmListTabs");
  if (!bar) {
    bar = doc.createElement("div");
    bar.id = "wmListTabs";
    bar.setAttribute("role", "tablist");
    for (const [unread, key] of [[false, "tabAll"], [true, "tabUnread"]] as const) {
      const button = doc.createElement("button");
      button.setAttribute("role", "tab");
      button.dataset.unread = String(unread);
      button.textContent = t(key);
      button.addEventListener("click", () => {
        if (about3.gViewWrapper) about3.gViewWrapper.showUnreadOnly = unread;
        update(about3, bar!);
      });
      bar.append(button);
    }
    header.after(bar);
  }
  update(about3, bar);
}
