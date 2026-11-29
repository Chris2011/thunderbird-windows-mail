/**
 * State of the compose window embedded in the reading pane (at most one).
 */

export interface Embed {
  /** about:3pane window that hosts the draft. */
  about3: ChromeWindow;
  /** iframe that loads messengercompose.xhtml. */
  frame: HTMLIFrameElement;
  /** Arguments passed to the compose window (like window.arguments). */
  args: unknown[];
  /** The compose window inside the iframe, once its document exists. */
  win: ChromeWindow | null;
  /** Compose request waiting until the current draft has been saved. */
  pendingArgs?: unknown[];
}

let current: Embed | null = null;

export const getEmbed = (): Embed | null => current;
export const setEmbed = (value: Embed | null): void => {
  current = value;
};
export const isComposingIn = (about3: ChromeWindow): boolean => !!current && current.about3 == about3;
