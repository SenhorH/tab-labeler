import browser from "webextension-polyfill";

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

const defaultStorage = browser.storage.local as LabelStorageArea;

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
  storage: LabelStorageArea = defaultStorage
): Promise<TabLabelMap> => {
  const result = await storage.get(LABELS_STORAGE_KEY);

  return normalizeStoredLabels(result[LABELS_STORAGE_KEY]);
};

export const getLabel = async (
  tabId: number,
  storage: LabelStorageArea = defaultStorage
): Promise<TabLabel | undefined> => {
  const labels = await getLabels(storage);

  return labels[String(tabId)];
};

export const saveLabel = async (
  input: SaveLabelInput,
  storage: LabelStorageArea = defaultStorage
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
  storage: LabelStorageArea = defaultStorage
): Promise<void> => {
  const labels = await getLabels(storage);
  delete labels[String(tabId)];

  await storage.set({ [LABELS_STORAGE_KEY]: labels });
};

export const clearLabels = async (storage: LabelStorageArea = defaultStorage): Promise<void> => {
  await storage.remove(LABELS_STORAGE_KEY);
};

