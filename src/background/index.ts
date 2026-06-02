import browser from "webextension-polyfill";
import type { Runtime } from "webextension-polyfill";
import { getLabel, removeLabel } from "../lib/labelStorage";
import { isExtensionMessage, MESSAGE_TYPES, type ContentReadyResponse } from "../lib/messages";

browser.runtime.onInstalled.addListener(() => {
  // Keeps the service worker active as the project grows.
});

browser.runtime.onMessage.addListener(async (message: unknown, sender: Runtime.MessageSender) => {
  if (!isExtensionMessage(message)) {
    return undefined;
  }

  if (message.type !== MESSAGE_TYPES.CONTENT_READY) {
    return undefined;
  }

  const tabId = sender.tab?.id;

  if (typeof tabId !== "number") {
    return { label: null } satisfies ContentReadyResponse;
  }

  const label = await getLabel(tabId);

  return { label: label ?? null } satisfies ContentReadyResponse;
});

browser.tabs.onRemoved.addListener((tabId) => {
  void removeLabel(tabId);
});
