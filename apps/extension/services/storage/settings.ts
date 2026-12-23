import type { UserPreferences } from "@shieldcircle/contracts";
import { getEntity, saveReport } from "./db";

const DEFAULTS: UserPreferences = { schemaVersion: 1, theme: "system", retentionLimit: 100, privateExports: true };
export async function getPreferences(): Promise<UserPreferences> { return (await getEntity("preferences", "preferences")) ?? DEFAULTS; }
export async function savePreferences(preferences: UserPreferences): Promise<void> {
  const retentionLimit = Number.isFinite(preferences.retentionLimit) ? Math.floor(preferences.retentionLimit) : DEFAULTS.retentionLimit;
  await saveReport(undefined, { ...preferences, retentionLimit: Math.min(1000, Math.max(1, retentionLimit)) });
}
export const resetPreferences = () => savePreferences(DEFAULTS);
