/**
 * Ambient declarations for the privileged Thunderbird environment the
 * experiment runs in. Thunderbird's chrome APIs (XPCOM, XUL elements, the
 * about:3pane globals, ...) have no published type definitions, so they are
 * typed loosely here on purpose.
 */

/* eslint-disable @typescript-eslint/no-explicit-any */

declare const Services: any;
declare const Cc: any;
declare const Ci: any;
declare const Components: any;
declare const ChromeUtils: any;
declare const IOUtils: any;
declare const PathUtils: any;

/** Injected by the build: true for the development build only. */
declare const __DEV__: boolean;

/** A Thunderbird chrome window (main window, about:3pane, compose, ...). */
type ChromeWindow = any;
/** A tabmail tab info object. */
type TabInfo = any;
