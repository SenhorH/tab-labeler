import type { TabLabel } from "./labelStorage";

export const MESSAGE_TYPES = {
  APPLY_LABEL: "tab-labeler.apply-label",
  RESET_LABEL: "tab-labeler.reset-label",
  CONTENT_READY: "tab-labeler.content-ready"
} as const;

export interface ApplyLabelMessage {
  type: typeof MESSAGE_TYPES.APPLY_LABEL;
  label: TabLabel;
}

export interface ResetLabelMessage {
  type: typeof MESSAGE_TYPES.RESET_LABEL;
  originalTitle?: string;
}

export interface ContentReadyMessage {
  type: typeof MESSAGE_TYPES.CONTENT_READY;
  currentTitle: string;
}

export type ExtensionMessage = ApplyLabelMessage | ResetLabelMessage | ContentReadyMessage;

export interface ContentReadyResponse {
  label: TabLabel | null;
}

export const isExtensionMessage = (message: unknown): message is ExtensionMessage => {
  if (typeof message !== "object" || message === null || !("type" in message)) {
    return false;
  }

  return Object.values(MESSAGE_TYPES).includes(
    (message as { type: string }).type as (typeof MESSAGE_TYPES)[keyof typeof MESSAGE_TYPES]
  );
};

