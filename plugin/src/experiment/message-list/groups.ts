/**
 * Message list grouped by date (Today, Yesterday, Last 7 Days, ...), with
 * Thunderbird's own collapsible group headers. New folders get it through the
 * default view flags (core/theme.ts); existing folders keep their saved view,
 * so each folder is switched once when it is first shown. Changing it later
 * via View > Sort by is respected.
 */

import { isOn } from "../core/options";
import { getString, setString } from "../core/prefs";

const PREF_DONE = "extensions.wm-dock.groupedFolders";

function doneFolders(): Set<string> {
  try {
    return new Set(JSON.parse(getString(PREF_DONE, "[]")));
  } catch {
    return new Set();
  }
}

export function groupByDateOnce(about3: ChromeWindow): void {
  const wrapper = about3.gViewWrapper;
  const uri = about3.gFolder?.URI;
  if (!isOn("groupByDate") || !uri || !wrapper?.dbView || !wrapper.isSingleFolder) return;
  const done = doneFolders();
  if (done.has(uri)) return;
  done.add(uri);
  setString(PREF_DONE, JSON.stringify([...done]));
  if (wrapper.showGroupedBySort || wrapper.primarySortType != Ci.nsMsgViewSortType.byDate) return;
  wrapper.showGroupedBySort = true;
  wrapper.dbView.doCommand(Ci.nsMsgViewCommandType.expandAll);
}
