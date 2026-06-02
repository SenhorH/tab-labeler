interface RuntimeApi {
  runtime: {
    lastError?: { message?: string };
    onMessage: {
      addListener(
        callback: (
          message: unknown,
          sender: unknown,
          sendResponse: (response?: unknown) => void
        ) => boolean | void
      ): void;
    };
    sendMessage(
      message: unknown,
      callback?: (response: unknown) => void
    ): Promise<unknown> | void;
  };
}

interface IncomingLabel {
  tabId: number;
  label: string;
  prefix: string;
  originalTitle: string;
  url?: string;
  updatedAt: number;
}

interface ContentReadyResponse {
  label: IncomingLabel | null;
}

const MESSAGE_TYPES = {
  APPLY_LABEL: "tab-labeler.apply-label",
  RESET_LABEL: "tab-labeler.reset-label",
  CONTENT_READY: "tab-labeler.content-ready"
} as const;

const extensionApi = globalThis as typeof globalThis & {
  browser?: RuntimeApi;
  chrome?: RuntimeApi;
};

const runtime = extensionApi.browser?.runtime ?? extensionApi.chrome?.runtime;

let activeLabel: IncomingLabel | undefined;
let naturalTitle = document.title;
let isApplyingTitle = false;
let observedTitleElement: HTMLTitleElement | null = null;
let titleObserver: MutationObserver | undefined;

const normalizeText = (value: string): string => value.trim().replace(/\s+/g, " ");

const formatTitle = (label: Pick<IncomingLabel, "label" | "prefix">): string => {
  const cleanLabel = normalizeText(label.label);
  const cleanPrefix = normalizeText(label.prefix);

  return cleanPrefix ? `${cleanPrefix} ${cleanLabel}` : cleanLabel;
};

const writeTitle = (title: string) => {
  isApplyingTitle = true;
  document.title = title;

  window.setTimeout(() => {
    isApplyingTitle = false;
  }, 0);
};

const applyLabel = (label: IncomingLabel) => {
  activeLabel = label;
  naturalTitle = label.originalTitle || naturalTitle || document.title;
  writeTitle(formatTitle(label));
};

const resetLabel = (originalTitle?: string) => {
  activeLabel = undefined;
  writeTitle(originalTitle || naturalTitle || document.title);
};

const handleTitleMutation = () => {
  if (isApplyingTitle) {
    return;
  }

  if (!activeLabel) {
    naturalTitle = document.title;
    return;
  }

  const desiredTitle = formatTitle(activeLabel);

  if (document.title !== desiredTitle) {
    naturalTitle = document.title;
    window.setTimeout(() => {
      if (activeLabel) {
        writeTitle(desiredTitle);
      }
    }, 0);
  }
};

const ensureTitleElement = (): HTMLTitleElement => {
  const existingTitle = document.querySelector("title");

  if (existingTitle) {
    return existingTitle;
  }

  const titleElement = document.createElement("title");
  titleElement.textContent = document.title;
  document.head.append(titleElement);

  return titleElement;
};

const observeTitleChanges = () => {
  const titleElement = ensureTitleElement();

  if (observedTitleElement === titleElement) {
    return;
  }

  titleObserver?.disconnect();
  observedTitleElement = titleElement;
  titleObserver = new MutationObserver(handleTitleMutation);
  titleObserver.observe(titleElement, {
    childList: true,
    characterData: true,
    subtree: true
  });
};

const observeTitleElementReplacement = () => {
  const headObserver = new MutationObserver(() => {
    observeTitleChanges();
    handleTitleMutation();
  });

  headObserver.observe(document.head, {
    childList: true
  });
};

const sendRuntimeMessage = async (message: unknown): Promise<unknown> => {
  if (!runtime) {
    return undefined;
  }

  if (extensionApi.browser?.runtime) {
    return extensionApi.browser.runtime.sendMessage(message);
  }

  return new Promise((resolve) => {
    runtime.sendMessage(message, (response) => {
      if (runtime.lastError) {
        resolve(undefined);
        return;
      }

      resolve(response);
    });
  });
};

runtime?.onMessage.addListener((message, _sender, sendResponse) => {
  if (typeof message !== "object" || message === null || !("type" in message)) {
    return false;
  }

  if (message.type === MESSAGE_TYPES.APPLY_LABEL && "label" in message) {
    applyLabel(message.label as IncomingLabel);
    sendResponse({ ok: true });
    return false;
  }

  if (message.type === MESSAGE_TYPES.RESET_LABEL) {
    resetLabel("originalTitle" in message ? String(message.originalTitle ?? "") : undefined);
    sendResponse({ ok: true });
    return false;
  }

  return false;
});

observeTitleChanges();
observeTitleElementReplacement();

void sendRuntimeMessage({
  type: MESSAGE_TYPES.CONTENT_READY,
  currentTitle: naturalTitle
}).then((response) => {
  const readyResponse = response as ContentReadyResponse | undefined;

  if (readyResponse?.label) {
    applyLabel(readyResponse.label);
  }
});

export {};
