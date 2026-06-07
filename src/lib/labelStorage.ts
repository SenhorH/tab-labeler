export const LABELS_STORAGE_KEY = "tab-labeler.labels";

export interface TabLabel {
  tabId: number;
  label: string;
  prefix: string;
  originalTitle: string;
  url?: string;
  updatedAt: number;
}

export type TabLabelMap = Record<string, TabLabel>;

export interface LabelStorageArea {
  get(keys?: string | string[] | Record<string, unknown> | null): Promise<Record<string, unknown>>;
  set(items: Record<string, unknown>): Promise<void>;
  remove(keys: string | string[]): Promise<void>;
}

export interface SaveLabelInput {
  tabId: number;
  label: string;
  prefix?: string;
  originalTitle: string;
  url?: string;
}

interface ExtensionStorageGlobal {
  browser?: {
    storage?: {
      local?: LabelStorageArea;
    };
  };
  chrome?: {
    storage?: {
      local?: LabelStorageArea;
    };
  };
}

const getDefaultStorage = (): LabelStorageArea => {
  const extensionGlobal = globalThis as typeof globalThis & ExtensionStorageGlobal;
  const storage =
    extensionGlobal.browser?.storage?.local ?? extensionGlobal.chrome?.storage?.local;

  if (!storage) {
    throw new Error("browser.storage.local is unavailable.");
  }

  return storage;
};

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const isTabLabel = (value: unknown): value is TabLabel => {
  if (!isObject(value)) {
    return false;
  }

  return (
    typeof value.tabId === "number" &&
    Number.isInteger(value.tabId) &&
    typeof value.label === "string" &&
    typeof value.prefix === "string" &&
    typeof value.originalTitle === "string" &&
    typeof value.updatedAt === "number" &&
    (typeof value.url === "string" || typeof value.url === "undefined")
  );
};

const normalizeStoredLabels = (value: unknown): TabLabelMap => {
  if (!isObject(value)) {
    return {};
  }

  return Object.fromEntries(
    Object.entries(value).filter(([, label]) => isTabLabel(label))
  ) as TabLabelMap;
};

export const normalizeLabelText = (value: string): string => value.trim().replace(/\s+/g, " ");

export const formatTabTitle = (label: Pick<TabLabel, "label" | "prefix">): string => {
  const cleanLabel = normalizeLabelText(label.label);
  const cleanPrefix = normalizeLabelText(label.prefix);

  return cleanPrefix ? `${cleanPrefix} ${cleanLabel}` : cleanLabel;
};

export const getLabels = async (
  storage: LabelStorageArea = getDefaultStorage()
): Promise<TabLabelMap> => {
  const result = await storage.get(LABELS_STORAGE_KEY);

  return normalizeStoredLabels(result[LABELS_STORAGE_KEY]);
};

export const getLabel = async (
  tabId: number,
  storage: LabelStorageArea = getDefaultStorage()
): Promise<TabLabel | undefined> => {
  const labels = await getLabels(storage);

  return labels[String(tabId)];
};

export const saveLabel = async (
  input: SaveLabelInput,
  storage: LabelStorageArea = getDefaultStorage()
): Promise<TabLabel> => {
  if (!Number.isInteger(input.tabId) || input.tabId < 0) {
    throw new Error("A valid tab id is required.");
  }

  const cleanLabel = normalizeLabelText(input.label);
  const cleanPrefix = normalizeLabelText(input.prefix ?? "");

  if (!cleanLabel) {
    throw new Error("A label is required.");
  }

  const labels = await getLabels(storage);
  const nextLabel: TabLabel = {
    tabId: input.tabId,
    label: cleanLabel,
    prefix: cleanPrefix,
    originalTitle: input.originalTitle,
    url: input.url,
    updatedAt: Date.now()
  };

  await storage.set({
    [LABELS_STORAGE_KEY]: {
      ...labels,
      [String(input.tabId)]: nextLabel
    }
  });

  return nextLabel;
};

export const removeLabel = async (
  tabId: number,
  storage: LabelStorageArea = getDefaultStorage()
): Promise<void> => {
  const labels = await getLabels(storage);
  delete labels[String(tabId)];

  await storage.set({ [LABELS_STORAGE_KEY]: labels });
};

export const clearLabels = async (
  storage: LabelStorageArea = getDefaultStorage()
): Promise<void> => {
  await storage.remove(LABELS_STORAGE_KEY);
};

/**
 * Tracker / session query parameters that we strip before deriving a URL key.
 * Two different visits to the same page with only these differing should map
 * to the same key, so that a tab reopened in a new tabId re-uses its label.
 */
const TRACKER_PARAMS = new Set([
  "utm_source",
  "utm_medium",
  "utm_campaign",
  "utm_term",
  "utm_content",
  "gclid",
  "fbclid",
  "fb_action_ids",
  "fb_action_types",
  "fb_source",
  "mc_cid",
  "mc_eid",
  "igshid",
  "yclid",
  "_ga",
  "_gl"
]);

/**
 * Build a stable, tracker-stripped key for a URL. Returns undefined for URLs
 * we never want to key on (browser-internal pages, file URLs, malformed
 * input) so callers can short-circuit.
 *
 * The key is `<lowercased origin>/<pathname>` with the trailing slash on
 * bare origins dropped. Query and hash are dropped after the tracker strip
 * so they don't fragment the key space.
 */
export const deriveUrlKey = (rawUrl: string): string | undefined => {
  if (typeof rawUrl !== "string" || rawUrl.length === 0) {
    return undefined;
  }

  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    return undefined;
  }

  // Browser-internal and local files are not useful as restore keys.
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    return undefined;
  }

  // Drop tracker params; keep everything else (route, id, etc.) intact.
  const kept: string[] = [];
  for (const [k, v] of url.searchParams.entries()) {
    if (TRACKER_PARAMS.has(k)) continue;
    kept.push(`${encodeURIComponent(k)}=${encodeURIComponent(v)}`);
  }
  kept.sort();

  const origin = url.origin.toLowerCase();
  let pathname = url.pathname || "/";
  // Collapse multiple slashes for cases like //foo that some servers emit.
  pathname = pathname.replace(/\/+/g, "/");
  if (pathname.length > 1 && pathname.endsWith("/")) {
    pathname = pathname.slice(0, -1);
  }

  return kept.length === 0
    ? `${origin}${pathname}`
    : `${origin}${pathname}?${kept.join("&")}`;
};

/**
 * Find a label whose stored URL maps to the same key as the supplied URL.
 * Used by the background script when a tab is created or finishes loading
 * and the tabId-keyed lookup misses: fall back to a stable URL hint.
 *
 * Returns the most recently updated match.
 */
export const findLabelByUrlKey = async (
  rawUrl: string,
  storage: LabelStorageArea = getDefaultStorage()
): Promise<TabLabel | undefined> => {
  const key = deriveUrlKey(rawUrl);
  if (!key) return undefined;

  const labels = await getLabels(storage);
  let best: TabLabel | undefined;
  for (const label of Object.values(labels)) {
    if (!label.url) continue;
    if (deriveUrlKey(label.url) !== key) continue;
    if (!best || label.updatedAt > best.updatedAt) {
      best = label;
    }
  }
  return best;
};
