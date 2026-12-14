"use client";

// Session handling shared by login, sign-out, page guards and the API client.

import { useEffect, useState } from "react";
import { API_BASE_URL, USE_MOCK_DATA } from "./api/client";
import { recordAudit } from "./auditTrail";

export type UserRole = "Manager" | "Team Leader";

export type SessionUser = {
  id: number;
  name: string;
  email: string;
  role: UserRole;
  role_id: number;
};

const TOKEN_KEY = "access_token";
const USER_KEY = "user";

export function getSessionUser(): SessionUser | null {
  if (typeof window === "undefined") return null;
  try {
    return JSON.parse(localStorage.getItem(USER_KEY) || "null") as SessionUser | null;
  } catch {
    return null;
  }
}

export function getToken() {
  return typeof window === "undefined" ? null : localStorage.getItem(TOKEN_KEY);
}

/** True when the JWT is missing, unreadable or past its `exp`. */
export function isTokenExpired(token: string | null) {
  if (!token) return true;
  try {
    const payload = JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));
    return typeof payload.exp === "number" && payload.exp * 1000 <= Date.now();
  } catch {
    return true;
  }
}

export function clearSession() {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
  localStorage.removeItem("token"); // legacy key from an older sign-out
}

export function signOut() {
  // Mock mode keeps the audit trail in this browser; the backend records POST /auth/logout itself.
  if (USE_MOCK_DATA && getSessionUser()) recordAudit("Signed Out", "Session", getSessionUser()!.id, "Signed out");
  clearSession();
  window.location.href = "/login";
}

/** POST /auth/login (the backend endpoint already exists). Saves the session. */
export async function login(email: string, password: string, role: UserRole) {
  if (!API_BASE_URL) {
    throw new Error("Backend API URL is not configured.");
  }

  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: email.trim(), password, role }),
    });
  } catch {
    throw new Error("Unable to reach the server. Please check your connection.");
  }

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(
      typeof data.detail === "string"
        ? data.detail
        : "Login failed. Please check your credentials."
    );
  }

  localStorage.setItem(TOKEN_KEY, data.access_token);
  localStorage.setItem(USER_KEY, JSON.stringify(data.user));
  if (USE_MOCK_DATA) recordAudit("Signed In", "Session", data.user.id, `Signed in as ${data.user.role === "Manager" ? "Reporting Manager" : data.user.role}`);
  return data.user as SessionUser;
}

export const homeFor = (role: UserRole) =>
  role === "Manager" ? "/manager/dashboard" : "/teamleader/resource-directory";

/**
 * Page guard: sends the user to /login when there is no valid session, and to
 * their own home page when they open the other role's screens.
 */
export function useRequireRole(role: UserRole) {
  const [user, setUser] = useState<SessionUser | null>(null);

  useEffect(() => {
    const sessionUser = getSessionUser();

    if (!sessionUser || isTokenExpired(getToken())) {
      clearSession();
      window.location.replace("/login");
      return;
    }

    if (sessionUser.role !== role) {
      window.location.replace(homeFor(sessionUser.role));
      return;
    }

    // Reading browser storage has to happen after mount.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setUser(sessionUser);
  }, [role]);

  return user;
}
