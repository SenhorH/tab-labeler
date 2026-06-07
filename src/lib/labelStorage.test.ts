import { beforeEach, describe, expect, it } from "vitest";
import {
  clearLabels,
  deriveUrlKey,
  findLabelByUrlKey,
  formatTabTitle,
  getLabel,
  getLabels,
  LABELS_STORAGE_KEY,
  removeLabel,
  saveLabel,
  type LabelStorageArea
} from "./labelStorage";

class MemoryStorage implements LabelStorageArea {
  private values: Record<string, unknown> = {};

  async get(keys?: string | string[] | Record<string, unknown> | null) {
    if (typeof keys === "string") {
      return { [keys]: this.values[keys] };
    }

    if (Array.isArray(keys)) {
      return Object.fromEntries(keys.map((key) => [key, this.values[key]]));
    }

    if (keys && typeof keys === "object") {
      return Object.fromEntries(
        Object.entries(keys).map(([key, fallback]) => [
          key,
          this.values[key] ?? fallback
        ])
      );
    }

    return { ...this.values };
  }

  async set(items: Record<string, unknown>) {
    this.values = {
      ...this.values,
      ...items
    };
  }

  async remove(keys: string | string[]) {
    for (const key of Array.isArray(keys) ? keys : [keys]) {
      delete this.values[key];
    }
  }

  seed(values: Record<string, unknown>) {
    this.values = values;
  }
}

describe("labelStorage", () => {
  let storage: MemoryStorage;

  beforeEach(() => {
    storage = new MemoryStorage();
  });

  it("saves normalized labels by tab id", async () => {
    const label = await saveLabel(
      {
        tabId: 42,
        label: "  Release    notes  ",
        prefix: " 📌 ",
        originalTitle: "Original title",
        url: "https://example.com"
      },
      storage
    );

    expect(label).toMatchObject({
      tabId: 42,
      label: "Release notes",
      prefix: "📌",
      originalTitle: "Original title",
      url: "https://example.com"
    });
    expect(await getLabel(42, storage)).toEqual(label);
  });

  it("formats titles with optional prefixes", () => {
    expect(formatTabTitle({ label: "Bug", prefix: "🐛" })).toBe("🐛 Bug");
    expect(formatTabTitle({ label: "Focus", prefix: "" })).toBe("Focus");
  });

  it("rejects empty labels", async () => {
    await expect(
      saveLabel(
        {
          tabId: 1,
          label: "   ",
          originalTitle: "Original title"
        },
        storage
      )
    ).rejects.toThrow("A label is required.");
  });

  it("removes one label without clearing others", async () => {
    await saveLabel({ tabId: 1, label: "One", originalTitle: "One title" }, storage);
    await saveLabel({ tabId: 2, label: "Two", originalTitle: "Two title" }, storage);

    await removeLabel(1, storage);

    expect(await getLabel(1, storage)).toBeUndefined();
    expect(await getLabel(2, storage)).toMatchObject({ label: "Two" });
  });

  it("clears the label storage key", async () => {
    await saveLabel({ tabId: 1, label: "One", originalTitle: "One title" }, storage);

    await clearLabels(storage);

    expect(await getLabels(storage)).toEqual({});
  });

  it("ignores malformed stored entries", async () => {
    storage.seed({
      [LABELS_STORAGE_KEY]: {
        valid: {
          tabId: 1,
          label: "Valid",
          prefix: "",
          originalTitle: "Original title",
          updatedAt: 100
        },
        invalid: {
          tabId: "not-a-number",
          label: "Invalid"
        }
      }
    });

    expect(await getLabels(storage)).toEqual({
      valid: {
        tabId: 1,
        label: "Valid",
        prefix: "",
        originalTitle: "Original title",
        updatedAt: 100
      }
    });
  });

  describe("deriveUrlKey", () => {
    it("strips common tracker params", () => {
      const a = deriveUrlKey("https://Example.com/path?utm_source=x&id=42");
      const b = deriveUrlKey("https://example.com/path?id=42&gclid=abc");
      expect(a).toBe("https://example.com/path?id=42");
      expect(a).toBe(b);
    });

    it("sorts remaining query params for stability", () => {
      expect(deriveUrlKey("https://example.com/p?b=2&a=1"))
        .toBe("https://example.com/p?a=1&b=2");
    });

    it("lowercases the origin and drops trailing slashes", () => {
      expect(deriveUrlKey("https://EXAMPLE.COM/Path/")).toBe("https://example.com/Path");
    });

    it("returns undefined for non-http(s) protocols", () => {
      expect(deriveUrlKey("chrome://settings")).toBeUndefined();
      expect(deriveUrlKey("about:blank")).toBeUndefined();
      expect(deriveUrlKey("file:///etc/passwd")).toBeUndefined();
    });

    it("returns undefined for empty or unparseable input", () => {
      expect(deriveUrlKey("")).toBeUndefined();
      expect(deriveUrlKey("not a url")).toBeUndefined();
    });
  });

  describe("findLabelByUrlKey", () => {
    it("matches labels whose stored URL shares the derived key", async () => {
      await saveLabel(
        {
          tabId: 1,
          label: "Roadmap",
          originalTitle: "Roadmap",
          url: "https://Example.com/roadmap?utm_source=email"
        },
        storage
      );
      const found = await findLabelByUrlKey("https://example.com/roadmap", storage);
      expect(found?.label).toBe("Roadmap");
    });

    it("returns the most recently updated match", async () => {
      await saveLabel(
        {
          tabId: 1,
          label: "Old",
          originalTitle: "Old",
          url: "https://example.com/p"
        },
        storage
      );
      // newer entry for the same URL
      await new Promise((r) => setTimeout(r, 5));
      await saveLabel(
        {
          tabId: 2,
          label: "New",
          originalTitle: "New",
          url: "https://example.com/p"
        },
        storage
      );
      const found = await findLabelByUrlKey("https://example.com/p", storage);
      expect(found?.label).toBe("New");
    });

    it("ignores labels with no stored URL", async () => {
      await saveLabel(
        { tabId: 1, label: "Bare", originalTitle: "Bare" },
        storage
      );
      expect(await findLabelByUrlKey("https://example.com/p", storage)).toBeUndefined();
    });
  });
});
