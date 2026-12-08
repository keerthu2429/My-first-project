"use client";

import { useSyncExternalStore } from "react";

// Shared sidebar state so the header (toggle button) and the sidebar
// (drawer / collapsed rail) stay in sync without prop drilling.

type SidebarState = {
  /** Desktop: sidebar shrunk to an icon-only rail. Persisted. */
  collapsed: boolean;
  /** Mobile/tablet: off-canvas drawer is open. */
  mobileOpen: boolean;
};

const STORAGE_KEY = "sidebarCollapsed";
const DESKTOP_QUERY = "(min-width: 1024px)";

const SERVER_STATE: SidebarState = { collapsed: false, mobileOpen: false };

let state: SidebarState = SERVER_STATE;
let loaded = false;
const listeners = new Set<() => void>();

function ensureLoaded() {
  if (loaded || typeof window === "undefined") return;
  loaded = true;
  try {
    state = {
      ...state,
      collapsed: localStorage.getItem(STORAGE_KEY) === "true",
    };
  } catch {
    // localStorage unavailable; keep defaults.
  }
}

function setState(partial: Partial<SidebarState>) {
  ensureLoaded();
  state = { ...state, ...partial };

  if (partial.collapsed !== undefined) {
    try {
      localStorage.setItem(STORAGE_KEY, String(state.collapsed));
    } catch {
      // ignore
    }
  }

  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function getSnapshot() {
  ensureLoaded();
  return state;
}

function getServerSnapshot() {
  return SERVER_STATE;
}

export function isDesktopViewport() {
  return (
    typeof window !== "undefined" &&
    window.matchMedia(DESKTOP_QUERY).matches
  );
}

/** Header button: collapses the rail on desktop, opens the drawer below it. */
export function toggleSidebar() {
  if (isDesktopViewport()) {
    setState({ collapsed: !getSnapshot().collapsed });
  } else {
    setState({ mobileOpen: !getSnapshot().mobileOpen });
  }
}

export function closeMobileSidebar() {
  if (getSnapshot().mobileOpen) {
    setState({ mobileOpen: false });
  }
}

export function useSidebar() {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}

export { DESKTOP_QUERY };
