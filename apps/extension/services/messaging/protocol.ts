import type { ScanMode } from "../scan/target";

export type ExtensionMessage =
  | { type: "SCAN_PREPARE"; tabId: number; mode: ScanMode; origin: string }
  | { type: "SCAN_PERMISSION"; tabId: number; operationId: string; granted: boolean }
  | { type: "SCAN_STATUS"; tabId: number }
  | { type: "SCAN_CANCEL"; tabId: number }
  | { type: "CAPTURE_CANCEL"; tabId: number }
  | { type: "CAPTURE_STATUS"; tabId: number }
  | { type: "CAPTURE_DOM"; tabId: number; reportId: string }
  | { type: "SAVE_REPORT"; reportId: string; tabId: number };

export function isExtensionMessage(value: unknown): value is ExtensionMessage {
  if (!value || typeof value !== "object" || !("type" in value)) return false;
  const message = value as Record<string, unknown>;
  const type = message.type;
  if (typeof type !== "string" || !["SCAN_PREPARE", "SCAN_PERMISSION", "SCAN_STATUS", "SCAN_CANCEL",
    "CAPTURE_CANCEL", "CAPTURE_STATUS", "CAPTURE_DOM", "SAVE_REPORT"].includes(type)) return false;
  if (typeof message.tabId !== "number" || !Number.isSafeInteger(message.tabId) || message.tabId < 0) return false;
  if (type === "SCAN_PREPARE") return (message.mode === "quick" || message.mode === "live") &&
    typeof message.origin === "string" && message.origin.length <= 300;
  if (type === "SCAN_PERMISSION") return typeof message.operationId === "string" && message.operationId.length === 36 &&
    typeof message.granted === "boolean";
  if (["CAPTURE_DOM", "SAVE_REPORT"].includes(type) && (typeof message.reportId !== "string" || message.reportId.length !== 36)) return false;
  return true;
}
