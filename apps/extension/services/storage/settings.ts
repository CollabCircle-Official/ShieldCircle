import type { UserPreferences } from "@shieldcircle/contracts";
import { getEntity, putEntity } from "./db";

const DEFAULTS: UserPreferences = { schemaVersion: 1, theme: "system", retentionLimit: 100, privateExports: true };
export async function getPreferences(): Promise<UserPreferences> { return (await getEntity("preferences", "preferences")) ?? DEFAULTS; }
export async function savePreferences(preferences: UserPreferences): Promise<void> { await putEntity("preferences", { ...preferences, id: "preferences" }); }
