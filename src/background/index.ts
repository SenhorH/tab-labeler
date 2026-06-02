import browser from "webextension-polyfill";

browser.runtime.onInstalled.addListener(() => {
  // Keeps the service worker active as the project grows.
});

