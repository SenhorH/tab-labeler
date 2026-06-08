import { loadSettings, saveSettings, type TabLabelerSettings } from "../lib/settings";

const form = document.querySelector<HTMLFormElement>("#settings-form");
const status = document.querySelector<HTMLParagraphElement>("form .status");
const syncInput = document.querySelector<HTMLInputElement>('input[name="syncLabels"]');
const presetsInput = document.querySelector<HTMLInputElement>('input[name="presetPrefixes"]');

const setStatus = (text: string, kind: "ok" | "err" | "" = ""): void => {
  if (!status) return;
  status.textContent = text;
  status.dataset.kind = kind;
};

const parsePresets = (raw: string): string[] =>
  raw
    .split(",")
    .map((entry) => entry.trim())
    .filter((entry) => entry.length > 0);

const render = (settings: TabLabelerSettings): void => {
  if (syncInput) syncInput.checked = settings.syncLabels;
  if (presetsInput) presetsInput.value = settings.presetPrefixes.join(", ");
};

const handleSubmit = async (event: SubmitEvent): Promise<void> => {
  event.preventDefault();
  if (!syncInput || !presetsInput) return;
  const next: TabLabelerSettings = {
    syncLabels: syncInput.checked,
    presetPrefixes: parsePresets(presetsInput.value),
  };
  try {
    await saveSettings(next);
    setStatus("Settings saved.", "ok");
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    setStatus(`Failed to save: ${message}`, "err");
  }
};

const init = async (): Promise<void> => {
  if (!form) return;
  form.addEventListener("submit", (event) => {
    void handleSubmit(event);
  });
  try {
    const settings = await loadSettings();
    render(settings);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    setStatus(`Failed to load: ${message}`, "err");
  }
};

void init();
