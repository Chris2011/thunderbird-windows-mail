/**
 * The add-on's own stylesheet, loaded into every document it touches.
 * It uses the Windows Mail theme colours (--wm-*) when the theme is
 * installed and falls back to Thunderbird's own colours otherwise.
 */

import css from "../styles/dock.css";
import { log } from "./log";

const CSS_URI = "data:text/css;charset=utf-8," + encodeURIComponent(css);
const styled = new WeakSet<object>();

export function addDockStyles(win: ChromeWindow | null | undefined): void {
  try {
    if (!win?.document || styled.has(win.document)) return;
    styled.add(win.document);
    win.windowUtils.loadSheetUsingURIString(CSS_URI, win.windowUtils.AUTHOR_SHEET);
  } catch (e) {
    log("addDockStyles", e);
  }
}
