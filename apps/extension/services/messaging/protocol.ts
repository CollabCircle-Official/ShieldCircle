export type ExtensionMessage =
  | { type: "CAPTURE_START"; tabId: number; url: string }
  | { type: "CAPTURE_STATUS"; tabId: number }
  | { type: "CAPTURE_DOM"; tabId: number; reportId: string }
  | { type: "SAVE_REPORT"; reportId: string; tabId: number }
  | { type: "OPEN_SIDE_PANEL"; tabId: number };

export function isExtensionMessage(value: unknown): value is ExtensionMessage {
  if (!value || typeof value !== "object" || !("type" in value)) return false;
  const message = value as Record<string, unknown>;
  const type = String(message.type);
  if (!["CAPTURE_START", "CAPTURE_STATUS", "CAPTURE_DOM", "SAVE_REPORT", "OPEN_SIDE_PANEL"].includes(type)) return false;
  if (typeof message.tabId !== "number" || !Number.isInteger(message.tabId) || message.tabId < 0) return false;
  if (["CAPTURE_START"].includes(type) && typeof message.url !== "string") return false;
  if (["CAPTURE_DOM", "SAVE_REPORT"].includes(type) && typeof message.reportId !== "string") return false;
  return true;
}
