"use client";

import { useEffect } from "react";
import { weeklyRequestsService } from "./api/services";

/**
 * Runs the weekly request scheduler while any app page is open: on load,
 * every minute and when the window regains focus. Each run is idempotent.
 */
export function useWeeklyScheduler() {
  useEffect(() => {
    const run = () => {
      weeklyRequestsService
        .runScheduler()
        .catch((error) => console.error("Weekly request scheduler failed:", error));
    };

    run();
    const timer = window.setInterval(run, 60_000);
    window.addEventListener("focus", run);

    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", run);
    };
  }, []);
}
