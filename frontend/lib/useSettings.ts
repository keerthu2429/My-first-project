"use client";

import { useEffect, useState } from "react";
import { settingsService } from "./api/services";
import { DEFAULT_SETTINGS, type AppSettings } from "./settings";

/**
 * Current settings for screens that show managed lists (designations, skills,
 * checklists, ...). Starts with the defaults and updates when the Reporting
 * Manager saves Settings (in this tab or another one).
 */
export function useSettings(): AppSettings {
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);

  useEffect(() => {
    const load = () => {
      settingsService
        .get()
        .then(setSettings)
        .catch((error) => console.error("Unable to load settings:", error));
    };
    const onStorage = (event: StorageEvent) => {
      if (event.key === null || event.key === "appSettings_v1") load();
    };

    load();
    window.addEventListener("settingsUpdated", load);
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener("settingsUpdated", load);
      window.removeEventListener("storage", onStorage);
    };
  }, []);

  return settings;
}
