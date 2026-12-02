/** WebExtension side of the add-on: the experiment API and the parts of browser.* used here. */

type ThemeState = "addon" | "userChrome" | "off";

declare const browser: {
  composeDock: {
    start(): Promise<void>;
    getThemeState(): Promise<ThemeState>;
    setThemeEnabled(enabled: boolean): Promise<ThemeState>;
    getOptions(): Promise<Record<string, boolean>>;
    getSites(): Promise<string[]>;
    setSites(list: string[]): Promise<string[]>;
    getSidebarImage(): Promise<string>;
    setSidebarImage(dataUrl: string): Promise<string>; // "" removes the picture
    setOption(name: string, value: boolean): Promise<Record<string, boolean>>;
  };
  i18n: { getMessage(name: string): string };
};
