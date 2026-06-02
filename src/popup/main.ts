import "./styles.css";
import browser from "webextension-polyfill";
import {
  clearLabels,
  formatTabTitle,
  getLabel,
  getLabels,
  removeLabel,
  saveLabel,
  type TabLabel
} from "../lib/labelStorage";
import { MESSAGE_TYPES, type ExtensionMessage } from "../lib/messages";

const app = document.querySelector<HTMLDivElement>("#app");
let activeTab: Awaited<ReturnType<typeof getCurrentTab>> | undefined;

const PRESETS = [
  { prefix: "✅", label: "Done" },
  { prefix: "🔥", label: "Important" },
  { prefix: "📌", label: "Read later" },
  { prefix: "🐛", label: "Bug" },
  { prefix: "🧪", label: "Testing" }
] as const;

const getRequiredElement = <T extends HTMLElement>(selector: string): T => {
  const element = document.querySelector<T>(selector);

  if (!element) {
    throw new Error(`Missing popup element: ${selector}`);
  }

  return element;
};

const getCurrentTab = async () => {
  const [tab] = await browser.tabs.query({
    active: true,
    currentWindow: true
  });

  return tab;
};

const setStatus = (message: string, tone: "info" | "error" = "info") => {
  const status = getRequiredElement<HTMLParagraphElement>("#status");
  status.textContent = message;
  status.dataset.tone = tone;
};

const renderPopup = () => {
  if (!app) {
    return;
  }

  app.innerHTML = `
    <main class="popup-shell">
      <header class="popup-header">
        <div>
          <p class="eyebrow">Tab Labeler</p>
          <h1>Browser Tab Renamer Extension</h1>
        </div>
      </header>

      <section class="panel current-tab" aria-labelledby="current-tab-heading">
        <h2 id="current-tab-heading">Current tab</h2>
        <p id="current-tab-title" class="current-title">Loading current tab...</p>
      </section>

      <form id="rename-form" class="panel rename-form">
        <label class="field compact-field" for="prefix-input">
          <span>Prefix</span>
          <input id="prefix-input" name="prefix" type="text" maxlength="4" placeholder="📌" autocomplete="off" />
        </label>

        <label class="field" for="label-input">
          <span>Custom label</span>
          <input id="label-input" name="label" type="text" maxlength="80" placeholder="Design review" autocomplete="off" />
        </label>

        <div class="preset-group" role="group" aria-label="Quick presets">
          ${PRESETS.map(
            (preset) => `
              <button
                class="preset-button"
                type="button"
                data-preset-prefix="${preset.prefix}"
                data-preset-label="${preset.label}"
              >
                ${preset.prefix} ${preset.label}
              </button>
            `
          ).join("")}
        </div>

        <div class="actions">
          <button id="save-label" type="submit">Rename</button>
          <button id="reset-label" class="secondary" type="button" disabled>Reset</button>
        </div>

        <p id="status" class="status" data-tone="info" role="status">Ready.</p>
      </form>

      <section class="panel labeled-tabs" aria-labelledby="labeled-tabs-heading">
        <div class="section-heading">
          <h2 id="labeled-tabs-heading">Renamed tabs</h2>
          <button id="clear-labels" class="text-button" type="button" disabled>Clear all</button>
        </div>
        <ul id="labeled-tabs-list" class="tabs-list">
          <li class="empty-state">No renamed tabs yet.</li>
        </ul>
      </section>
    </main>
  `;
};

const getActiveTabId = (): number => {
  if (typeof activeTab?.id !== "number") {
    throw new Error("No active tab id is available.");
  }

  return activeTab.id;
};

const notifyTab = async (tabId: number, message: ExtensionMessage): Promise<boolean> => {
  try {
    await browser.tabs.sendMessage(tabId, message);
    return true;
  } catch (error) {
    console.warn(error);
    return false;
  }
};

const notifyActiveTab = async (message: ExtensionMessage): Promise<boolean> =>
  notifyTab(getActiveTabId(), message);

const renderLabeledTabs = async () => {
  const list = getRequiredElement<HTMLUListElement>("#labeled-tabs-list");
  const labels = await getLabels();
  const tabs = await browser.tabs.query({});
  const openTabIds = new Set(
    tabs.flatMap((tab) => (typeof tab.id === "number" ? [tab.id] : []))
  );
  const openLabels = Object.values(labels)
    .filter((label) => openTabIds.has(label.tabId))
    .sort((left, right) => right.updatedAt - left.updatedAt);

  list.replaceChildren();

  if (openLabels.length === 0) {
    const item = document.createElement("li");
    item.className = "empty-state";
    item.textContent = "No renamed tabs yet.";
    list.append(item);
    return;
  }

  for (const label of openLabels) {
    const tab = tabs.find((candidate) => candidate.id === label.tabId);
    list.append(createLabeledTabItem(label, tab?.title));
  }
};

const createLabeledTabItem = (label: TabLabel, currentTitle?: string): HTMLLIElement => {
  const item = document.createElement("li");
  item.className = "tab-item";

  const title = document.createElement("span");
  title.className = "tab-label";
  title.textContent = formatTabTitle(label);

  const meta = document.createElement("span");
  meta.className = "tab-meta";
  meta.textContent = currentTitle ?? label.url ?? "Open tab";

  item.append(title, meta);
  return item;
};

const loadSavedLabelForCurrentTab = async () => {
  const prefixInput = getRequiredElement<HTMLInputElement>("#prefix-input");
  const labelInput = getRequiredElement<HTMLInputElement>("#label-input");

  if (typeof activeTab?.id !== "number") {
    return;
  }

  const savedLabel = await getLabel(activeTab.id);

  if (!savedLabel) {
    return;
  }

  prefixInput.value = savedLabel.prefix;
  labelInput.value = savedLabel.label;
};

const updateActionState = async () => {
  const resetButton = getRequiredElement<HTMLButtonElement>("#reset-label");
  const clearButton = getRequiredElement<HTMLButtonElement>("#clear-labels");
  const labels = await getLabels();
  const activeLabel =
    typeof activeTab?.id === "number" ? labels[String(activeTab.id)] : undefined;

  resetButton.disabled = !activeLabel;
  clearButton.disabled = Object.keys(labels).length === 0;
};

const hydratePopup = async () => {
  const labelInput = getRequiredElement<HTMLInputElement>("#label-input");
  const prefixInput = getRequiredElement<HTMLInputElement>("#prefix-input");
  const form = getRequiredElement<HTMLFormElement>("#rename-form");
  const resetButton = getRequiredElement<HTMLButtonElement>("#reset-label");
  const clearButton = getRequiredElement<HTMLButtonElement>("#clear-labels");
  const presetButtons = document.querySelectorAll<HTMLButtonElement>(".preset-button");
  const currentTitle = getRequiredElement<HTMLParagraphElement>("#current-tab-title");

  try {
    activeTab = await getCurrentTab();
    currentTitle.textContent = activeTab?.title ?? "Untitled tab";
    await loadSavedLabelForCurrentTab();
    await renderLabeledTabs();
    await updateActionState();
  } catch (error) {
    console.error(error);
    currentTitle.textContent = "Unable to read current tab.";
    setStatus("Current tab details are unavailable.", "error");
  }

  form.addEventListener("submit", async (event) => {
    event.preventDefault();

    try {
      const tabId = getActiveTabId();
      const existingLabel = await getLabel(tabId);
      const savedLabel = await saveLabel({
        tabId,
        label: labelInput.value,
        prefix: prefixInput.value,
        originalTitle: existingLabel?.originalTitle ?? activeTab?.title ?? "Untitled tab",
        url: activeTab?.url
      });
      const didApply = await notifyActiveTab({
        type: MESSAGE_TYPES.APPLY_LABEL,
        label: savedLabel
      });

      setStatus(
        didApply
          ? `Renamed to "${formatTabTitle(savedLabel)}".`
          : "Saved locally. This page cannot be renamed by extensions.",
        didApply ? "info" : "error"
      );
      await renderLabeledTabs();
      await updateActionState();
    } catch (error) {
      console.error(error);
      setStatus(error instanceof Error ? error.message : "Unable to save label.", "error");
    }
  });

  resetButton.addEventListener("click", async () => {
    try {
      const tabId = getActiveTabId();
      const existingLabel = await getLabel(tabId);
      await removeLabel(tabId);
      const didReset = await notifyActiveTab({
        type: MESSAGE_TYPES.RESET_LABEL,
        originalTitle: existingLabel?.originalTitle
      });
      prefixInput.value = "";
      labelInput.value = "";
      setStatus(
        didReset
          ? "Current tab title reset."
          : "Label removed locally. This page cannot be updated by extensions.",
        didReset ? "info" : "error"
      );
      await renderLabeledTabs();
      await updateActionState();
    } catch (error) {
      console.error(error);
      setStatus("Unable to reset this tab.", "error");
    }
  });

  clearButton.addEventListener("click", async () => {
    try {
      const existingLabels = await getLabels();
      await Promise.all(
        Object.values(existingLabels).map((label) =>
          notifyTab(label.tabId, {
            type: MESSAGE_TYPES.RESET_LABEL,
            originalTitle: label.originalTitle
          })
        )
      );
      await clearLabels();
      prefixInput.value = "";
      labelInput.value = "";
      setStatus("All labels cleared.");
      await renderLabeledTabs();
      await updateActionState();
    } catch (error) {
      console.error(error);
      setStatus("Unable to clear labels.", "error");
    }
  });

  presetButtons.forEach((button) => {
    button.addEventListener("click", () => {
      prefixInput.value = button.dataset.presetPrefix ?? "";
      labelInput.value = button.dataset.presetLabel ?? "";
      setStatus("Preset selected.");
      labelInput.focus();
    });
  });

  labelInput.focus();
};

renderPopup();
void hydratePopup();
