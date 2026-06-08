export const SETTINGS_STORAGE_KEY = "tab-labeler.settings";

export interface TabLabelerSettings {
  /** Whether newly-saved labels should also be written to chrome.storage.sync. */
  syncLabels: boolean;
  /** Comma-separated list of preset prefixes the popup can quick-apply. */
  presetPrefixes: string[];
}

export const DEFAULT_SETTINGS: TabLabelerSettings = {
  syncLabels: false,
  presetPrefixes: [],
};

export interface SettingsStorageArea {
  get(keys?: string | string[] | Record<string, unknown> | null): Promise<Record<string, unknown>>;
  set(items: Record<string, unknown>): Promise<void>;
}

interface ExtensionStorageGlobal {
  browser?: {
    storage?: {
      local?: SettingsStorageArea;
      sync?: SettingsStorageArea;
    };
  };
  chrome?: {
    storage?: {
      local?: SettingsStorageArea;
      sync?: SettingsStorageArea;
    };
  };
}

const extensionGlobal = globalThis as typeof globalThis & ExtensionStorageGlobal;

export const getSettingsStorage = (): SettingsStorageArea => {
  const storage =
    extensionGlobal.browser?.storage?.local ?? extensionGlobal.chrome?.storage?.local;
  if (!storage) {
    throw new Error("browser.storage.local is unavailable.");
  }
  return storage;
};

const isTabLabelerSettings = (value: unknown): value is TabLabelerSettings => {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Record<string, unknown>;
  if (typeof candidate.syncLabels !== "boolean") return false;
  if (!Array.isArray(candidate.presetPrefixes)) return false;
  return candidate.presetPrefixes.every((entry) => typeof entry === "string");
};

export const loadSettings = async (
  storage: SettingsStorageArea = getSettingsStorage()
): Promise<TabLabelerSettings> => {
  const result = await storage.get(SETTINGS_STORAGE_KEY);
  const stored = result[SETTINGS_STORAGE_KEY];
  if (isTabLabelerSettings(stored)) {
    return {
      syncLabels: stored.syncLabels,
      presetPrefixes: [...stored.presetPrefixes],
    };
  }
  return { ...DEFAULT_SETTINGS };
};

export const saveSettings = async (
  settings: TabLabelerSettings,
  storage: SettingsStorageArea = getSettingsStorage()
): Promise<void> => {
  if (!isTabLabelerSettings(settings)) {
    throw new Error("Refusing to save malformed settings object.");
  }
  await storage.set({ [SETTINGS_STORAGE_KEY]: settings });
};
