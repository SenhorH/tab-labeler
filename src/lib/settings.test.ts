import { describe, it, expect } from "vitest";
import {
  DEFAULT_SETTINGS,
  SETTINGS_STORAGE_KEY,
  loadSettings,
  saveSettings,
  type SettingsStorageArea,
  type TabLabelerSettings,
} from "./settings";

class MemoryStorage implements SettingsStorageArea {
  private data: Record<string, unknown> = {};
  async get(keys?: string | string[] | Record<string, unknown> | null) {
    if (keys === undefined || keys === null) {
      return { ...this.data };
    }
    if (typeof keys === "string") {
      return { [keys]: this.data[keys] };
    }
    if (Array.isArray(keys)) {
      const result: Record<string, unknown> = {};
      for (const key of keys) result[key] = this.data[key];
      return result;
    }
    const result: Record<string, unknown> = { ...keys };
    for (const key of Object.keys(keys)) {
      if (key in this.data) result[key] = this.data[key];
    }
    return result;
  }
  async set(items: Record<string, unknown>) {
    Object.assign(this.data, items);
  }
}

describe("loadSettings", () => {
  it("returns DEFAULT_SETTINGS when nothing is stored", async () => {
    const storage = new MemoryStorage();
    const loaded = await loadSettings(storage);
    expect(loaded).toEqual(DEFAULT_SETTINGS);
  });

  it("returns the stored settings when they are well-formed", async () => {
    const storage = new MemoryStorage();
    const stored: TabLabelerSettings = {
      syncLabels: true,
      presetPrefixes: ["Work", "Read Later"],
    };
    await storage.set({ [SETTINGS_STORAGE_KEY]: stored });
    const loaded = await loadSettings(storage);
    expect(loaded).toEqual(stored);
  });

  it("falls back to DEFAULT_SETTINGS when the stored payload is malformed", async () => {
    const storage = new MemoryStorage();
    await storage.set({ [SETTINGS_STORAGE_KEY]: { syncLabels: "yes" } });
    const loaded = await loadSettings(storage);
    expect(loaded).toEqual(DEFAULT_SETTINGS);
  });

  it("returns a defensive copy of the preset list", async () => {
    const storage = new MemoryStorage();
    await storage.set({
      [SETTINGS_STORAGE_KEY]: { syncLabels: false, presetPrefixes: ["a"] },
    });
    const loaded = await loadSettings(storage);
    loaded.presetPrefixes.push("b");
    const reloaded = await loadSettings(storage);
    expect(reloaded.presetPrefixes).toEqual(["a"]);
  });
});

describe("saveSettings", () => {
  it("writes the settings under the documented key", async () => {
    const storage = new MemoryStorage();
    const next: TabLabelerSettings = {
      syncLabels: true,
      presetPrefixes: ["P1"],
    };
    await saveSettings(next, storage);
    const result = await storage.get(SETTINGS_STORAGE_KEY);
    expect(result[SETTINGS_STORAGE_KEY]).toEqual(next);
  });

  it("rejects malformed settings instead of writing them", async () => {
    const storage = new MemoryStorage();
    await expect(
      saveSettings(
        // intentionally wrong shape
        { syncLabels: "yes", presetPrefixes: [] } as unknown as TabLabelerSettings,
        storage
      )
    ).rejects.toThrow(/malformed/i);
    const result = await storage.get(SETTINGS_STORAGE_KEY);
    expect(result[SETTINGS_STORAGE_KEY]).toBeUndefined();
  });
});
