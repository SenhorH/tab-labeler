import "./styles.css";
import browser from "webextension-polyfill";

const app = document.querySelector<HTMLDivElement>("#app");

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

        <div class="actions">
          <button id="save-label" type="submit">Rename</button>
          <button id="reset-label" class="secondary" type="button">Reset</button>
        </div>

        <p id="status" class="status" data-tone="info" role="status">Ready.</p>
      </form>

      <section class="panel labeled-tabs" aria-labelledby="labeled-tabs-heading">
        <div class="section-heading">
          <h2 id="labeled-tabs-heading">Renamed tabs</h2>
          <button id="clear-labels" class="text-button" type="button">Clear all</button>
        </div>
        <ul id="labeled-tabs-list" class="tabs-list">
          <li class="empty-state">No renamed tabs yet.</li>
        </ul>
      </section>
    </main>
  `;
};

const hydratePopup = async () => {
  const labelInput = getRequiredElement<HTMLInputElement>("#label-input");
  const form = getRequiredElement<HTMLFormElement>("#rename-form");
  const currentTitle = getRequiredElement<HTMLParagraphElement>("#current-tab-title");

  try {
    const tab = await getCurrentTab();
    currentTitle.textContent = tab?.title ?? "Untitled tab";
  } catch (error) {
    console.error(error);
    currentTitle.textContent = "Unable to read current tab.";
    setStatus("Current tab details are unavailable.", "error");
  }

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    setStatus("Rename controls are ready.");
  });

  labelInput.focus();
};

renderPopup();
void hydratePopup();
