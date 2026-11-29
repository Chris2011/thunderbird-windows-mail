/** WebExtension side of the add-on: the experiment API and the parts of browser.* used here. */

type ThemeState = "addon" | "userChrome" | "off";

declare const browser: {
  composeDock: {
    start(): Promise<void>;
    getThemeState(): Promise<ThemeState>;
    setThemeEnabled(enabled: boolean): Promise<ThemeState>;
  };
  i18n: { getMessage(name: string): string };
};
