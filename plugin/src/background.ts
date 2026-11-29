/**
 * Background script: starts the privileged part of the add-on.
 */

declare const browser: { composeDock: { start(): Promise<void> } };

browser.composeDock.start();
